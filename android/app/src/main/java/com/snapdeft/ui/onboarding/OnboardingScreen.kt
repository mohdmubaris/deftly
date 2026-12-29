package com.snapdeft.ui.onboarding

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.Aurora
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftLogo
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.nav.Destination
import kotlinx.coroutines.launch

private data class Page(val icon: androidx.compose.ui.graphics.vector.ImageVector, val title: Int, val body: Int)

/** Three friendly pages, then into the app (optionally straight to sign-in). */
@Composable
fun OnboardingScreen() {
    val pages = listOf(
        Page(Icons.Rounded.Apps, R.string.onb_1_title, R.string.onb_1_body),
        Page(Icons.Rounded.Lock, R.string.onb_2_title, R.string.onb_2_body),
        Page(Icons.Rounded.AutoAwesome, R.string.onb_3_title, R.string.onb_3_body),
    )
    val pager = rememberPagerState { pages.size }
    val scope = rememberCoroutineScope()
    fun finish(signIn: Boolean) = scope.launch {
        if (signIn) AppGraph.inbox.offerDestination(Destination.SignIn)
        AppGraph.settings.setOnboardingDone(true)
    }
    Box(Modifier.fillMaxSize()) {
        Aurora(Modifier.fillMaxSize(), intensity = 0.8f)
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                SnapdeftLogo(size = 40.dp)
                Spacer(Modifier.weight(1f))
                if (pager.currentPage < pages.lastIndex) {
                    TextButton(onClick = { finish(false) }) { Text(stringResource(R.string.action_skip)) }
                }
            }
            HorizontalPager(pager, Modifier.weight(1f)) { i ->
                val page = pages[i]
                Column(
                    Modifier.fillMaxSize(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                ) {
                    IconTile(page.icon, size = 96.dp)
                    Text(stringResource(page.title), style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
                    Text(stringResource(page.body), style = MaterialTheme.typography.bodyLarge, color = Snapdeft.colors.ink2, textAlign = TextAlign.Center)
                }
            }
            val pageLabel = stringResource(R.string.onb_page, pager.currentPage + 1, pages.size)
            Row(Modifier.fillMaxWidth().padding(vertical = 16.dp).semantics { contentDescription = pageLabel }, horizontalArrangement = Arrangement.Center) {
                repeat(pages.size) { i ->
                    Box(
                        Modifier.padding(4.dp).height(8.dp).width(if (i == pager.currentPage) 24.dp else 8.dp).clip(CircleShape)
                            .background(if (i == pager.currentPage) Snapdeft.colors.accent else Snapdeft.colors.line),
                    )
                }
            }
            if (pager.currentPage < pages.lastIndex) {
                GradientButton(stringResource(R.string.action_next), { scope.launch { pager.animateScrollToPage(pager.currentPage + 1) } }, Modifier.fillMaxWidth())
            } else {
                GradientButton(stringResource(R.string.onb_get_started), { finish(false) }, Modifier.fillMaxWidth())
                TextButton(onClick = { finish(true) }, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text(stringResource(R.string.onb_sign_in)) }
            }
        }
    }
}

@Suppress("unused")
private val unused = Color.Transparent to 0.dp.let { Modifier.size(it) }
