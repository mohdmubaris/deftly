package app.deftly.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import app.deftly.AppGraph
import app.deftly.core.designsystem.DeftlyTheme
import app.deftly.core.designsystem.LocalSnackbarHostState
import app.deftly.core.haptics.LocalHaptics
import app.deftly.core.haptics.rememberHaptics
import app.deftly.core.settings.AppSettings
import app.deftly.ui.lock.AppLockGate
import app.deftly.ui.onboarding.OnboardingScreen
import app.deftly.ui.shell.AppShell

@Composable
fun DeftlyRoot() {
    val settingsState by AppGraph.settings.settings.collectAsState(initial = null)
    val settings: AppSettings = settingsState ?: run {
        Box(Modifier.fillMaxSize().background(Color.Transparent))
        return
    }
    DeftlyTheme(accent = settings.accent, appearance = settings.appearance, reduceMotion = settings.reduceMotion) {
        val haptics = rememberHaptics(settings.haptics)
        val snackbar = remember { SnackbarHostState() }
        CompositionLocalProvider(LocalHaptics provides haptics, LocalSnackbarHostState provides snackbar) {
            Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
                if (!settings.onboardingDone) {
                    OnboardingScreen()
                } else {
                    AppShell(settings)
                }
                AppLockGate(enabled = settings.appLock)
            }
        }
    }
}
