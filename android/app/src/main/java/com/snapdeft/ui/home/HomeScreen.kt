package com.snapdeft.ui.home

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Lightbulb
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Audiotrack
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.InsertDriveFile
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.auth.AuthState
import com.snapdeft.core.data.FileKind
import com.snapdeft.core.data.LibraryItemEntity
import com.snapdeft.core.designsystem.Aurora
import com.snapdeft.core.designsystem.BannerTone
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.SnapdeftLogo
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.GradientIconTile
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.PromoCarousel
import com.snapdeft.core.designsystem.SectionHeader
import com.snapdeft.core.designsystem.ToolCard
import com.snapdeft.core.files.FileSize
import com.snapdeft.BuildConfig
import com.snapdeft.core.nav.Hrefs
import com.snapdeft.core.nav.LinkTarget
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.settings.AppSettings
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.tools.Tools
import com.snapdeft.ui.shell.LocalBottomBarPadding
import com.snapdeft.ui.tools.badgeLabel
import java.util.Calendar

@Suppress("UNUSED_PARAMETER")
@Composable
fun HomeScreen(settings: AppSettings) {
    val nav = LocalAppNavigator.current
    val context = LocalContext.current
    val auth by AppGraph.auth.state.collectAsState()
    val config by AppGraph.config.config.collectAsState()
    val recents by remember { AppGraph.library.recent(12) }.collectAsState(initial = emptyList())
    val bottom = LocalBottomBarPadding.current
    val c = Snapdeft.colors

    val hour = remember { Calendar.getInstance().get(Calendar.HOUR_OF_DAY) }
    val greeting = stringResource(
        when (hour) {
            in 5..11 -> R.string.home_greeting_morning
            in 12..17 -> R.string.home_greeting_afternoon
            else -> R.string.home_greeting_evening
        },
    )
    val name = (auth as? AuthState.SignedIn)?.user?.firstName
    val title = greetingText(config.content.appGreeting, name) ?: if (name != null) stringResource(R.string.home_greeting_with_name, greeting, name) else greeting
    val tips = stringArrayResource(R.array.home_tips)
    val tip = remember(tips) { tips[(Calendar.getInstance().get(Calendar.DAY_OF_YEAR)) % tips.size] }
    val tools = Tools.all.filter { config.isToolEnabled(it.id.id) }

    Box(Modifier.fillMaxSize()) {
        Aurora(Modifier.fillMaxWidth().height(360.dp))
        LazyColumn(
            Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars),
            contentPadding = PaddingValues(bottom = bottom.calculateBottomPadding() + 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                Row(
                    Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                title,
                                style = MaterialTheme.typography.headlineMedium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f, fill = false),
                            )
                        }
                        Text(stringResource(R.string.home_free_line), style = MaterialTheme.typography.bodyMedium, color = c.ink2)
                    }
                    SnapdeftLogo(size = 44.dp)
                }
            }
            if (config.activePromos.isNotEmpty()) {
                item {
                    PromoCarousel(config.activePromos, onOpen = { promo ->
                        when (val t = Hrefs.resolve(promo.href, BuildConfig.WEB_BASE_URL)) {
                            is LinkTarget.InApp -> AppGraph.inbox.offerDestination(t.destination)
                            is LinkTarget.External -> openLink(context, t.url)
                            null -> Unit
                        }
                    })
                }
            }
            if (config.maintenance) {
                item { InfoBanner(stringResource(R.string.banner_maintenance), Modifier.padding(horizontal = 20.dp), tone = BannerTone.Warning) }
            }
            if (config.banner.enabled && config.banner.text.isNotBlank()) {
                item {
                    InfoBanner(
                        config.banner.text,
                        Modifier.padding(horizontal = 20.dp),
                        actionText = config.banner.url?.let { stringResource(R.string.action_learn_more) },
                        onAction = config.banner.url?.let { url -> { openLink(context, url) } },
                    )
                }
            }
            item { SectionHeader(stringResource(R.string.home_tools), Modifier.padding(horizontal = 20.dp)) }
            items(tools.chunked(2)) { row ->
                Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    row.forEach { tool ->
                        ToolCard(
                            tool = tool,
                            badge = badgeLabel(config.tool(tool.id.id).badge),
                            index = tools.indexOf(tool),
                            onClick = { nav.openTool(tool.id) },
                            modifier = Modifier.weight(1f),
                        )
                    }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            item {
                SnapdeftCard(Modifier.padding(horizontal = 20.dp).fillMaxWidth(), onClick = { nav.openWeb("/boards") }) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        IconTile(Icons.Rounded.Dashboard, size = 40.dp)
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.home_boards_title), style = MaterialTheme.typography.titleMedium)
                            Text(stringResource(R.string.home_boards_body), style = MaterialTheme.typography.bodySmall, color = c.ink2)
                        }
                    }
                }
            }
            item {
                SectionHeader(
                    stringResource(R.string.home_recents),
                    Modifier.padding(horizontal = 20.dp),
                    action = if (recents.isNotEmpty()) stringResource(R.string.home_see_all) else null,
                    onAction = { nav.openLibrary() },
                )
            }
            item {
                if (recents.isEmpty()) {
                    Row(
                        Modifier.padding(horizontal = 20.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        IconTile(Icons.Rounded.Lock, Snapdeft.colors.ink2, size = 36.dp)
                        Text(stringResource(R.string.home_recents_empty), style = MaterialTheme.typography.bodyMedium, color = c.ink2)
                    }
                } else {
                    LazyRow(contentPadding = PaddingValues(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(recents, key = { it.id }) { RecentCard(it) { nav.openLibrary() } }
                    }
                }
            }
            item {
                SnapdeftCard(Modifier.padding(horizontal = 20.dp).fillMaxWidth()) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        IconTile(Icons.Rounded.Lightbulb, size = 40.dp)
                        Column {
                            Text(stringResource(R.string.home_tip_title), style = MaterialTheme.typography.labelLarge, color = c.accent)
                            Text(tip, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RecentCard(item: LibraryItemEntity, onClick: () -> Unit) {
    val icon = when (FileKind.fromId(item.kind)) {
        FileKind.Pdf -> Icons.Rounded.PictureAsPdf
        FileKind.Image -> Icons.Rounded.Image
        FileKind.Video -> Icons.Rounded.Movie
        FileKind.Audio -> Icons.Rounded.Audiotrack
        FileKind.Document -> Icons.Rounded.Description
        FileKind.Code -> Icons.Rounded.InsertDriveFile
    }
    Surface(onClick = onClick, shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.surface, modifier = Modifier.width(150.dp)) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            GradientIconTile(icon, size = 36.dp)
            Text(item.title, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(FileSize.format(item.sizeBytes), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
        }
    }
}

/** Fills the dashboard greeting ("Hello, {name} 👋"); drops the name part when signed out. */
internal fun greetingText(raw: String, name: String?): String? {
    // Design v3: no emoji in UI, even when the dashboard copy has one.
    val template = raw.replace(Regex("""[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}\x{FE0F}\x{200D}]"""), "").trim()
    if (template.isBlank()) return null
    return if (name != null) template.replace("{name}", name)
    else template.replace(Regex("""[,،]?\s*\{name}"""), "").replace(Regex("""\s{2,}"""), " ").trim()
}

internal fun openLink(context: android.content.Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

@Suppress("unused")
private val unusedBg = Modifier.background(Color.Transparent).size(0.dp)
