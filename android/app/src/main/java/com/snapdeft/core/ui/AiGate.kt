package com.snapdeft.core.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.auth.AuthState
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.network.FeatureFlags
import com.snapdeft.core.network.RemoteConfig

/** AI / API features and the remote-config flag that switches each one on. */
enum class AiFeature(val requiresSignIn: Boolean, val enabledIn: (FeatureFlags) -> Boolean) {
    PdfChat(true, { it.aiChat }),
    EnhancedOcr(true, { it.aiOcr }),
    FormFill(true, { it.aiFormFill }),
    Transcription(true, { it.transcription }),
    Summaries(true, { it.summaries }),
    AiBackgrounds(true, { it.aiBackgrounds }),
    /** Price check sends the token when signed in but works signed-out too. */
    PriceCheck(false, { it.priceCheck }),
    RemoteBackgroundRemoval(true, { it.remoteBackgroundRemoval }),
}

fun RemoteConfig.isEnabled(feature: AiFeature): Boolean = !maintenance && feature.enabledIn(features)

/**
 * Gate for AI features: checks remote config, Firebase configuration and sign-in, and shows the
 * right prompt ("Sign in to use AI features", "Sign-in isn't configured yet", "Not available right
 * now"). Call [AiGate.run] from a click handler; the block runs only when the feature can be used.
 */
class AiGate internal constructor(
    private val check: (AiFeature) -> AiBlock?,
    private val show: (AiBlock) -> Unit,
) {
    fun run(feature: AiFeature, block: () -> Unit) {
        val blocked = check(feature)
        if (blocked == null) block() else show(blocked)
    }

    /** True when [run] would execute right away (useful for showing a lock hint). */
    fun isReady(feature: AiFeature): Boolean = check(feature) == null
}

enum class AiBlock { NotConfigured, SignedOut, Disabled }

@Composable
fun rememberAiGate(): AiGate {
    val auth by AppGraph.auth.state.collectAsState()
    val config by AppGraph.config.config.collectAsState()
    var dialog by remember { mutableStateOf<AiBlock?>(null) }
    val nav = LocalAppNavigator.current

    dialog?.let { block ->
        AlertDialog(
            onDismissRequest = { dialog = null },
            icon = { Icon(Icons.Rounded.AutoAwesome, contentDescription = null) },
            title = {
                Text(
                    stringResource(
                        when (block) {
                            AiBlock.NotConfigured -> R.string.auth_not_configured
                            AiBlock.SignedOut -> R.string.ai_sign_in_title
                            AiBlock.Disabled -> R.string.ai_unavailable_title
                        },
                    ),
                )
            },
            text = {
                Text(
                    stringResource(
                        when (block) {
                            AiBlock.NotConfigured -> R.string.auth_not_configured_body
                            AiBlock.SignedOut -> R.string.ai_sign_in_body
                            AiBlock.Disabled -> R.string.ai_unavailable_body
                        },
                    ),
                )
            },
            confirmButton = {
                if (block == AiBlock.SignedOut) {
                    TextButton(onClick = { dialog = null; nav.openSignIn() }) { Text(stringResource(R.string.auth_sign_in)) }
                } else {
                    TextButton(onClick = { dialog = null }) { Text(stringResource(R.string.action_ok)) }
                }
            },
            dismissButton = if (block == AiBlock.SignedOut) {
                { TextButton(onClick = { dialog = null }) { Text(stringResource(R.string.action_not_now)) } }
            } else null,
        )
    }

    return remember(auth, config) {
        AiGate(
            check = { feature ->
                when {
                    !config.isEnabled(feature) -> AiBlock.Disabled
                    feature.requiresSignIn && auth is AuthState.NotConfigured -> AiBlock.NotConfigured
                    feature.requiresSignIn && auth !is AuthState.SignedIn -> AiBlock.SignedOut
                    else -> null
                }
            },
            show = { dialog = it },
        )
    }
}
