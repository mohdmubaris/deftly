package com.snapdeft.ui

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
import com.snapdeft.AppGraph
import com.snapdeft.core.designsystem.SnapdeftTheme
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.haptics.rememberHaptics
import com.snapdeft.core.settings.AppSettings
import com.snapdeft.ui.lock.AppLockGate
import com.snapdeft.ui.onboarding.OnboardingScreen
import com.snapdeft.ui.shell.AppShell

@Composable
fun SnapdeftRoot() {
    val settingsState by AppGraph.settings.settings.collectAsState(initial = null)
    val settings: AppSettings = settingsState ?: run {
        Box(Modifier.fillMaxSize().background(Color.Transparent))
        return
    }
    SnapdeftTheme(accent = settings.accent, appearance = settings.appearance, reduceMotion = settings.reduceMotion) {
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
