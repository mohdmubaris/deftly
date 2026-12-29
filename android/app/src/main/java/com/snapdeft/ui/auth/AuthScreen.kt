package com.snapdeft.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.auth.AuthState
import com.snapdeft.core.designsystem.BannerTone
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftLogo
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.SecondaryButton
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.ui.findActivity
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.launch

/** Sign in / create account: Google (Credential Manager), Apple (Firebase OAuth) and email. */
@Composable
fun AuthScreen(onDone: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val auth by AppGraph.auth.state.collectAsState()
    var signUp by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var resetOpen by remember { mutableStateOf(false) }
    val signedInMsg = stringResource(R.string.auth_signed_in)

    LaunchedEffect(auth) {
        if (auth is AuthState.SignedIn) {
            AppGraph.push.registerIfPossible()
            snackbar.showSnackbar(signedInMsg)
            onDone()
        }
    }

    fun run(block: suspend () -> Unit) {
        busy = true
        error = null
        scope.launch {
            runCatching { block() }.onFailure { error = it.userMessage(context) }
            busy = false
        }
    }

    ToolScaffold(title = stringResource(if (signUp) R.string.auth_title_sign_up else R.string.auth_title_sign_in), onBack = onDone) { p ->
        if (!AppGraph.auth.isConfigured) {
            EmptyState(
                androidx.compose.material.icons.Icons.Rounded.Visibility,
                stringResource(R.string.auth_not_configured),
                stringResource(R.string.auth_not_configured_body),
                Modifier.padding(p),
            )
            return@ToolScaffold
        }
        Column(
            Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).padding(horizontal = 24.dp).imePadding().navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            SnapdeftLogo(size = 72.dp)
            Text(stringResource(R.string.auth_subtitle), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2, textAlign = TextAlign.Center)
            error?.let { InfoBanner(it, tone = BannerTone.Error) }
            GradientButton(stringResource(R.string.auth_continue_passkey), {
                context.findActivity()?.let { a -> run { AppGraph.passkeys.signIn(a) } }
            }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Key, enabled = !busy)
            SecondaryButton(stringResource(R.string.auth_continue_google), {
                context.findActivity()?.let { a -> run { AppGraph.auth.signInWithGoogle(a) } }
            }, Modifier.fillMaxWidth(), enabled = !busy)
            SecondaryButton(stringResource(R.string.auth_continue_apple), {
                context.findActivity()?.let { a -> run { AppGraph.auth.signInWithApple(a) } }
            }, Modifier.fillMaxWidth(), enabled = !busy)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                HorizontalDivider(Modifier.weight(1f), color = Snapdeft.colors.line)
                Text(stringResource(R.string.auth_or), style = MaterialTheme.typography.labelMedium, color = Snapdeft.colors.ink2)
                HorizontalDivider(Modifier.weight(1f), color = Snapdeft.colors.line)
            }
            if (signUp) {
                OutlinedTextField(name, { name = it }, label = { Text(stringResource(R.string.auth_name)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            }
            val emailOk = email.isBlank() || android.util.Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()
            OutlinedTextField(
                email, { email = it },
                label = { Text(stringResource(R.string.auth_email)) },
                singleLine = true,
                isError = !emailOk,
                supportingText = if (!emailOk) { { Text(stringResource(R.string.auth_email_invalid)) } } else null,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                modifier = Modifier.fillMaxWidth(),
            )
            val pwOk = !signUp || password.isEmpty() || password.length >= 8
            OutlinedTextField(
                password, { password = it },
                label = { Text(stringResource(R.string.auth_password)) },
                singleLine = true,
                isError = !pwOk,
                supportingText = if (!pwOk) { { Text(stringResource(R.string.auth_password_short)) } } else null,
                visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                trailingIcon = {
                    IconButton(onClick = { showPassword = !showPassword }) {
                        Icon(
                            if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                            stringResource(if (showPassword) R.string.auth_hide_password else R.string.auth_show_password),
                        )
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )
            GradientButton(
                stringResource(if (signUp) R.string.auth_create_account else R.string.auth_sign_in),
                {
                    run {
                        if (signUp) AppGraph.auth.signUpWithEmail(email, password, name.ifBlank { null })
                        else AppGraph.auth.signInWithEmail(email, password)
                    }
                },
                Modifier.fillMaxWidth(),
                enabled = email.isNotBlank() && emailOk && password.isNotEmpty() && pwOk,
                loading = busy,
            )
            if (!signUp) TextButton(onClick = { resetOpen = true }) { Text(stringResource(R.string.auth_forgot)) }
            TextButton(onClick = { signUp = !signUp; error = null }) {
                Text(stringResource(if (signUp) R.string.auth_have_account else R.string.auth_no_account))
            }
            Text(stringResource(R.string.auth_legal), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2, textAlign = TextAlign.Center)
            Spacer(Modifier.height(24.dp))
        }
    }

    if (resetOpen) {
        var resetEmail by remember { mutableStateOf(email) }
        var sent by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { resetOpen = false },
            title = { Text(stringResource(R.string.auth_reset_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(stringResource(if (sent) R.string.auth_check_email else R.string.auth_reset_body))
                    if (!sent) OutlinedTextField(resetEmail, { resetEmail = it }, singleLine = true, label = { Text(stringResource(R.string.auth_email)) })
                }
            },
            confirmButton = {
                if (sent) {
                    TextButton(onClick = { resetOpen = false }) { Text(stringResource(R.string.action_done)) }
                } else {
                    TextButton(enabled = resetEmail.isNotBlank(), onClick = {
                        scope.launch {
                            runCatching { AppGraph.auth.sendPasswordReset(resetEmail) }
                                .onSuccess { sent = true }
                                .onFailure { error = it.userMessage(context); resetOpen = false }
                        }
                    }) { Text(stringResource(R.string.auth_reset_send)) }
                }
            },
            dismissButton = { if (!sent) TextButton(onClick = { resetOpen = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}
