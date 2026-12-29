package com.snapdeft.ui.lock

import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.snapdeft.R
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftLogo
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.ui.findActivity

/** Covers the app with a lock screen until biometrics / device credential succeed. */
@Composable
fun AppLockGate(enabled: Boolean) {
    var locked by rememberSaveable { mutableStateOf(enabled) }
    var backgroundedAt by rememberSaveable { mutableStateOf(0L) }
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner, enabled) {
        val obs = LifecycleEventObserver { _, e ->
            when (e) {
                Lifecycle.Event.ON_STOP -> backgroundedAt = System.currentTimeMillis()
                // Re-lock after 30 s in the background.
                Lifecycle.Event.ON_START -> if (enabled && backgroundedAt > 0 && System.currentTimeMillis() - backgroundedAt > 30_000) locked = true
                else -> Unit
            }
        }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs) }
    }
    if (!enabled) {
        locked = false
        return
    }
    if (!locked) return

    val title = stringResource(R.string.lock_prompt_title)
    val subtitle = stringResource(R.string.lock_prompt_subtitle)
    fun prompt() {
        val activity = context.findActivity() as? FragmentActivity ?: run { locked = false; return }
        val p = BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { locked = false }
        })
        p.authenticate(
            BiometricPrompt.PromptInfo.Builder().setTitle(title).setSubtitle(subtitle)
                .setAllowedAuthenticators(BIOMETRIC_WEAK or DEVICE_CREDENTIAL).build(),
        )
    }
    LaunchedEffect(Unit) { prompt() }
    Column(
        Modifier.fillMaxSize().background(Snapdeft.colors.black).padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterVertically),
    ) {
        SnapdeftLogo(size = 88.dp)
        Text(stringResource(R.string.lock_title), style = MaterialTheme.typography.headlineSmall, color = androidx.compose.ui.graphics.Color.White)
        GradientButton(stringResource(R.string.lock_unlock), { prompt() })
    }
}
