package com.snapdeft.ui.shell

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Apps
import androidx.compose.material.icons.outlined.FolderOpen
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.material3.SnackbarHost
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.snapdeft.AppGraph
import com.snapdeft.BuildConfig
import com.snapdeft.R
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.nav.AppNavigator
import com.snapdeft.core.nav.Destination
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.settings.AppSettings
import com.snapdeft.core.tools.ToolId
import com.snapdeft.ui.auth.AuthScreen
import com.snapdeft.ui.home.HomeScreen
import com.snapdeft.ui.library.LibraryScreen
import com.snapdeft.ui.more.AboutScreen
import com.snapdeft.ui.more.AppearanceScreen
import com.snapdeft.ui.more.MoreScreen
import com.snapdeft.ui.more.NotificationsScreen
import com.snapdeft.ui.more.PermissionsScreen
import com.snapdeft.ui.more.PlansScreen
import com.snapdeft.ui.more.ProfileScreen
import com.snapdeft.ui.more.StorageScreen
import com.snapdeft.ui.tools.ToolHost
import com.snapdeft.ui.tools.ToolsScreen

object Routes {
    const val HOME = "home"
    const val TOOLS = "tools"
    const val LIBRARY = "library"
    const val MORE = "more"
    const val TOOL = "tool/{id}?action={action}"
    const val AUTH = "auth"
    const val SETTINGS = "settings/{section}"

    val tabs = setOf(HOME, TOOLS, LIBRARY, "$LIBRARY?filter={filter}", MORE)

    fun tool(id: ToolId, action: String?): String =
        if (action == null) "tool/${id.id}" else "tool/${id.id}?action=${Uri.encode(action)}"

    fun settings(section: String) = "settings/$section"
}

/** Bottom padding tab screens need so content can scroll above the floating bar. */
val LocalBottomBarPadding = staticCompositionLocalOf { PaddingValues(0.dp) }

private class ShellNavigator(
    private val nav: NavHostController,
    private val context: android.content.Context,
) : AppNavigator {
    override fun openTool(tool: ToolId, action: String?) {
        com.snapdeft.core.network.Analytics.toolOpen(tool)
        nav.navigate(Routes.tool(tool, action)) { launchSingleTop = true }
    }

    override fun openToolWith(tool: ToolId, uris: List<Uri>, action: String?) {
        AppGraph.inbox.putFiles(tool, uris)
        openTool(tool, action ?: com.snapdeft.core.tools.ToolActions.IMPORT)
    }

    override fun openSignIn() {
        nav.navigate(Routes.AUTH) { launchSingleTop = true }
    }

    override fun openLibrary(filter: String?) = tab(if (filter == null) Routes.LIBRARY else "${Routes.LIBRARY}?filter=$filter")

    override fun openSettings(section: String?) {
        if (section == null) tab(Routes.MORE) else nav.navigate(Routes.settings(section)) { launchSingleTop = true }
    }

    override fun openWeb(path: String) {
        val url = BuildConfig.WEB_BASE_URL.trimEnd('/') + "/" + path.trimStart('/')
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
        }
    }

    override fun back() {
        if (!nav.popBackStack()) tab(Routes.HOME)
    }

    fun tab(route: String) {
        nav.navigate(route) {
            popUpTo(nav.graph.findStartDestination().id) { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }
}

@Composable
fun AppShell(settings: AppSettings) {
    val nav = rememberNavController()
    val context = LocalContext.current
    val navigator = remember(nav) { ShellNavigator(nav, context) }
    val backStack by nav.currentBackStackEntryAsState()
    val route = backStack?.destination?.route
    val onTab = route == null || route in Routes.tabs
    val backdrop = rememberGlassBackdrop()
    val reduce = Snapdeft.reduceMotion
    val snackbar = LocalSnackbarHostState.current

    // Deep links / shortcuts / widgets / notification taps.
    val pending by AppGraph.inbox.pendingDestination.collectAsState()
    LaunchedEffect(pending) {
        val d = pending ?: return@LaunchedEffect
        AppGraph.inbox.clearDestination()
        when (d) {
            Destination.Home -> navigator.tab(Routes.HOME)
            Destination.Tools -> navigator.tab(Routes.TOOLS)
            is Destination.Library -> navigator.openLibrary(d.filter)
            is Destination.Settings -> navigator.openSettings(d.section)
            is Destination.Tool -> navigator.openTool(d.tool, d.action)
            Destination.SignIn -> navigator.openSignIn()
        }
    }

    // Tool screens are counted by openTool.
    LaunchedEffect(route) {
        val screen = route?.substringBefore('?')?.substringBefore('/') ?: return@LaunchedEffect
        if (screen != "tool") com.snapdeft.core.network.Analytics.screen("/$screen")
    }

    val items = listOf(
        BarItem(Routes.HOME, stringResource(R.string.tab_home), Icons.Outlined.Home, Icons.Rounded.Home),
        BarItem(Routes.TOOLS, stringResource(R.string.tab_tools), Icons.Outlined.Apps, Icons.Rounded.Apps),
        BarItem(Routes.LIBRARY, stringResource(R.string.tab_library), Icons.Outlined.FolderOpen, Icons.Rounded.FolderOpen),
        BarItem(Routes.MORE, stringResource(R.string.tab_more), Icons.Outlined.MoreHoriz, Icons.Rounded.MoreHoriz),
    )
    val selectedTab = when {
        route == null -> Routes.HOME
        route.startsWith(Routes.LIBRARY) -> Routes.LIBRARY
        else -> route
    }

    val enter: EnterTransition = if (reduce) EnterTransition.None else
        fadeIn(spring(stiffness = 400f)) + slideInHorizontally(spring(dampingRatio = 0.8f, stiffness = 400f)) { it / 10 }
    val exit: ExitTransition = if (reduce) ExitTransition.None else fadeOut(spring(stiffness = 600f))
    val popEnter: EnterTransition = if (reduce) EnterTransition.None else fadeIn(spring(stiffness = 400f))
    val popExit: ExitTransition = if (reduce) ExitTransition.None else
        fadeOut(spring(stiffness = 600f)) + slideOutHorizontally(spring(dampingRatio = 0.8f, stiffness = 400f)) { it / 10 }

    CompositionLocalProvider(
        LocalAppNavigator provides navigator,
        LocalBottomBarPadding provides PaddingValues(bottom = 104.dp),
    ) {
        Box(Modifier.fillMaxSize()) {
            Box(Modifier.fillMaxSize().glassBackdropSource(backdrop, enabled = onTab)) {
                NavHost(
                    navController = nav,
                    startDestination = Routes.HOME,
                    enterTransition = { enter },
                    exitTransition = { exit },
                    popEnterTransition = { popEnter },
                    popExitTransition = { popExit },
                ) {
                    composable(Routes.HOME) { HomeScreen(settings) }
                    composable(Routes.TOOLS) { ToolsScreen() }
                    composable(
                        "${Routes.LIBRARY}?filter={filter}",
                        arguments = listOf(navArgument("filter") { type = NavType.StringType; nullable = true; defaultValue = null }),
                    ) { entry -> LibraryScreen(initialFilter = entry.arguments?.getString("filter")) }
                    composable(Routes.MORE) { MoreScreen(settings) }
                    composable(
                        Routes.TOOL,
                        arguments = listOf(
                            navArgument("id") { type = NavType.StringType },
                            navArgument("action") { type = NavType.StringType; nullable = true; defaultValue = null },
                        ),
                    ) { entry ->
                        ToolHost(
                            toolId = entry.arguments?.getString("id"),
                            action = entry.arguments?.getString("action"),
                            onBack = navigator::back,
                        )
                    }
                    composable(Routes.AUTH) { AuthScreen(onDone = navigator::back) }
                    composable(
                        Routes.SETTINGS,
                        arguments = listOf(navArgument("section") { type = NavType.StringType }),
                    ) { entry ->
                        when (entry.arguments?.getString("section")) {
                            "appearance" -> AppearanceScreen(settings, onBack = navigator::back)
                            "storage" -> StorageScreen(settings, onBack = navigator::back)
                            "profile" -> ProfileScreen(settings, onBack = navigator::back)
                            "notifications" -> NotificationsScreen(settings, onBack = navigator::back)
                            "about" -> AboutScreen(onBack = navigator::back)
                            "permissions" -> PermissionsScreen(onBack = navigator::back)
                            "plans" -> PlansScreen(onBack = navigator::back)
                            "passkeys" -> com.snapdeft.ui.more.PasskeysScreen(onBack = navigator::back)
                            else -> MoreScreen(settings)
                        }
                    }
                }
            }

            if (onTab) {
                GlassBottomBar(
                    items = items,
                    selectedRoute = selectedTab,
                    onSelect = { navigator.tab(it.route) },
                    backdrop = backdrop,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .windowInsetsPadding(WindowInsets.navigationBars)
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                )
            }

            SnackbarHost(
                snackbar,
                Modifier
                    .align(Alignment.BottomCenter)
                    .windowInsetsPadding(WindowInsets.navigationBars)
                    .padding(bottom = if (onTab) 92.dp else 8.dp, start = 12.dp, end = 12.dp),
            )

            ShareTargetSheet()
        }
    }
}
