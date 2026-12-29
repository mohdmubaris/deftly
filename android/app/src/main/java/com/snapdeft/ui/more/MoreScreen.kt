package com.snapdeft.ui.more

import android.content.Intent
import android.net.Uri
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Badge
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.Gavel
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Insights
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.PersonRemove
import androidx.compose.material.icons.rounded.PrivacyTip
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Vibration
import androidx.compose.material.icons.rounded.WorkspacePremium
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.background
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.biometric.BiometricManager
import androidx.core.os.LocaleListCompat
import com.snapdeft.AppGraph
import com.snapdeft.BuildConfig
import com.snapdeft.R
import com.snapdeft.core.auth.AuthState
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.SnapdeftLogo
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.settings.AppSettings
import com.snapdeft.core.ui.userMessage
import com.snapdeft.ui.shell.LocalBottomBarPadding
import kotlinx.coroutines.launch

/** More tab: the settings hub (account, plans, appearance, storage, privacy, about). */
@Composable
fun MoreScreen(settings: AppSettings) {
    val nav = LocalAppNavigator.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val auth by AppGraph.auth.state.collectAsState()
    val bottom = LocalBottomBarPadding.current
    val user = (auth as? AuthState.SignedIn)?.user

    var confirmSignOut by remember { mutableStateOf(false) }
    var confirmDeleteAccount by remember { mutableStateOf(false) }
    var confirmDeleteData by remember { mutableStateOf(false) }
    var chooseLanguage by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }

    val msgSignedOut = stringResource(R.string.auth_signed_out)
    val msgDeleted = stringResource(R.string.account_deleted)
    val msgDataDeleted = stringResource(R.string.delete_data_done)
    val biometricOk = remember {
        BiometricManager.from(context).canAuthenticate(
            BiometricManager.Authenticators.BIOMETRIC_WEAK or BiometricManager.Authenticators.DEVICE_CREDENTIAL,
        ) == BiometricManager.BIOMETRIC_SUCCESS
    }

    LazyColumn(
        Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = bottom.calculateBottomPadding() + 24.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        item { Text(stringResource(R.string.more_title), style = MaterialTheme.typography.displaySmall, modifier = Modifier.padding(bottom = 8.dp)) }
        item { AccountCard(user = user, onSignIn = { nav.openSignIn() }, onProfile = { nav.openSettings("profile") }) }
        item {
            SettingsGroup(null, Modifier.padding(top = 12.dp)) {
                SettingsRow(
                    stringResource(R.string.settings_plans),
                    subtitle = stringResource(R.string.settings_plans_desc),
                    icon = Icons.Rounded.WorkspacePremium,
                    trailing = { AiBadge(showText = false) },
                    onClick = { nav.openSettings("plans") },
                )
            }
        }
        item {
            SettingsGroup(stringResource(R.string.section_appearance)) {
                SettingsRow(stringResource(R.string.appearance_title), icon = Icons.Rounded.Palette, onClick = { nav.openSettings("appearance") })
                SettingsDivider()
                SettingsRow(
                    stringResource(R.string.settings_language),
                    subtitle = currentLanguageLabel(),
                    icon = Icons.Rounded.Language,
                    onClick = { chooseLanguage = true },
                )
            }
        }
        item {
            SettingsGroup(stringResource(R.string.section_general)) {
                SettingsRow(stringResource(R.string.settings_profile), subtitle = stringResource(R.string.settings_profile_desc), icon = Icons.Rounded.Badge, onClick = { nav.openSettings("profile") })
                SettingsDivider()
                SettingsRow(stringResource(R.string.storage_title), icon = Icons.Rounded.Folder, onClick = { nav.openSettings("storage") })
                SettingsDivider()
                SettingsRow(stringResource(R.string.settings_notifications), icon = Icons.Rounded.NotificationsActive, onClick = { nav.openSettings("notifications") })
                SettingsDivider()
                SettingsRow(
                    stringResource(R.string.permissions_title),
                    subtitle = stringResource(R.string.permissions_row_desc),
                    icon = Icons.Rounded.Shield,
                    onClick = { nav.openSettings("permissions") },
                )
                SettingsDivider()
                SettingsSwitch(
                    stringResource(R.string.settings_haptics),
                    settings.haptics,
                    { v -> scope.launch { AppGraph.settings.setHaptics(v) } },
                    subtitle = stringResource(R.string.settings_haptics_desc),
                    icon = Icons.Rounded.Vibration,
                )
                SettingsDivider()
                SettingsSwitch(
                    stringResource(R.string.settings_app_lock),
                    settings.appLock && biometricOk,
                    { v -> scope.launch { AppGraph.settings.setAppLock(v) } },
                    subtitle = stringResource(if (biometricOk) R.string.settings_app_lock_desc else R.string.app_lock_unavailable),
                    icon = Icons.Rounded.Fingerprint,
                    enabled = biometricOk,
                )
            }
        }
        item {
            SettingsGroup(stringResource(R.string.section_privacy)) {
                SettingsRow(stringResource(R.string.settings_privacy), icon = Icons.Rounded.PrivacyTip, onClick = { nav.openWeb("/privacy") })
                SettingsDivider()
                SettingsSwitch(
                    stringResource(R.string.usage_stats),
                    settings.usageStats,
                    { v -> scope.launch { AppGraph.settings.setUsageStats(v) } },
                    subtitle = stringResource(R.string.usage_stats_desc),
                    icon = Icons.Rounded.Insights,
                )
                SettingsDivider()
                SettingsRow(stringResource(R.string.settings_terms), icon = Icons.Rounded.Gavel, onClick = { nav.openWeb("/terms") })
                SettingsDivider()
                SettingsRow(
                    stringResource(R.string.settings_delete_data),
                    subtitle = stringResource(R.string.settings_delete_data_desc),
                    icon = Icons.Rounded.DeleteForever,
                    tint = Snapdeft.colors.danger,
                    chevron = false,
                    onClick = { confirmDeleteData = true },
                )
            }
        }
        if (user != null) {
            item {
                SettingsGroup(stringResource(R.string.section_account)) {
                    SettingsRow(
                        stringResource(R.string.passkeys_title),
                        subtitle = stringResource(R.string.passkeys_desc),
                        icon = Icons.Rounded.Key,
                        onClick = { nav.openSettings("passkeys") },
                    )
                    SettingsDivider()
                    SettingsRow(stringResource(R.string.appearance_colour), icon = Icons.Rounded.Palette, onClick = { nav.openSettings("appearance") })
                    SettingsDivider()
                    SettingsRow(stringResource(R.string.auth_sign_out), icon = Icons.AutoMirrored.Rounded.Logout, chevron = false, onClick = { confirmSignOut = true })
                    SettingsDivider()
                    SettingsRow(
                        stringResource(R.string.account_delete),
                        subtitle = stringResource(R.string.account_delete_desc),
                        icon = Icons.Rounded.PersonRemove,
                        tint = Snapdeft.colors.danger,
                        chevron = false,
                        onClick = { confirmDeleteAccount = true },
                    )
                }
            }
        }
        item {
            SettingsGroup(stringResource(R.string.section_about)) {
                SettingsRow(
                    stringResource(R.string.settings_about),
                    subtitle = stringResource(R.string.about_version, BuildConfig.VERSION_NAME),
                    icon = Icons.Rounded.Info,
                    onClick = { nav.openSettings("about") },
                )
            }
        }
    }

    if (chooseLanguage) {
        LanguageDialog(onDismiss = { chooseLanguage = false })
    }
    if (confirmSignOut) {
        AlertDialog(
            onDismissRequest = { confirmSignOut = false },
            title = { Text(stringResource(R.string.auth_sign_out_confirm_title)) },
            text = { Text(stringResource(R.string.auth_sign_out_confirm_body)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmSignOut = false
                    scope.launch { AppGraph.account.signOut(); snackbar.showSnackbar(msgSignedOut) }
                }) { Text(stringResource(R.string.auth_sign_out)) }
            },
            dismissButton = { TextButton(onClick = { confirmSignOut = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
    if (confirmDeleteData) {
        AlertDialog(
            onDismissRequest = { confirmDeleteData = false },
            title = { Text(stringResource(R.string.delete_data_title)) },
            text = { Text(stringResource(R.string.delete_data_body)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmDeleteData = false
                    scope.launch {
                        AppGraph.library.clearAll()
                        AppGraph.files.clearAll()
                        AppGraph.settings.clearAll()
                        snackbar.showSnackbar(msgDataDeleted)
                    }
                }) { Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmDeleteData = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
    if (confirmDeleteAccount) {
        var typed by remember { mutableStateOf("") }
        val word = stringResource(R.string.account_delete_confirm_word)
        AlertDialog(
            onDismissRequest = { if (!busy) confirmDeleteAccount = false },
            title = { Text(stringResource(R.string.account_delete_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(stringResource(R.string.account_delete_body))
                    OutlinedTextField(
                        value = typed,
                        onValueChange = { typed = it },
                        singleLine = true,
                        label = { Text(stringResource(R.string.account_delete_type)) },
                        enabled = !busy,
                    )
                }
            },
            confirmButton = {
                TextButton(
                    enabled = typed.trim() == word && !busy,
                    onClick = {
                        busy = true
                        scope.launch {
                            val result = runCatching { AppGraph.account.deleteAccount() }
                            busy = false
                            confirmDeleteAccount = false
                            snackbar.showSnackbar(result.fold({ msgDeleted }, { it.userMessage(context) }))
                        }
                    },
                ) { Text(stringResource(if (busy) R.string.account_deleting else R.string.action_delete), color = Snapdeft.colors.danger) }
            },
            dismissButton = { TextButton(enabled = !busy, onClick = { confirmDeleteAccount = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}

@Composable
private fun AccountCard(user: com.snapdeft.core.auth.AuthUser?, onSignIn: () -> Unit, onProfile: () -> Unit) {
    val me by AppGraph.account.me.collectAsState()
    androidx.compose.runtime.LaunchedEffect(user?.uid) { AppGraph.account.refreshMe() }
    SnapdeftCard(Modifier.fillMaxWidth()) {
        if (user == null) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                IconTile(Icons.Rounded.AccountCircle, size = 48.dp)
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.account_not_signed_in_title), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
                    Text(stringResource(R.string.account_not_signed_in_body), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
            }
            Spacer(Modifier.height(12.dp))
            GradientButton(stringResource(R.string.auth_sign_in), onSignIn, Modifier.fillMaxWidth(), height = 48.dp)
        } else {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                SnapdeftLogo(size = 48.dp)
                Column(Modifier.weight(1f)) {
                    Text(user.displayName ?: user.email.orEmpty(), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
                    user.email?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2) }
                    Text(
                        stringResource(if (user.emailVerified) R.string.account_verified else R.string.account_unverified),
                        style = MaterialTheme.typography.labelSmall,
                        color = if (user.emailVerified) Snapdeft.colors.success else Snapdeft.colors.warning,
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
            CreditsMeter(me?.credits)
            TextButton(onClick = onProfile, modifier = Modifier.align(Alignment.End)) { Text(stringResource(R.string.settings_profile)) }
        }
    }
}

/** AI credits meter: plan name, "used / limit" with a gradient bar, and the reset period. */
@Composable
private fun CreditsMeter(credits: com.snapdeft.core.network.Credits?) {
    val c = Snapdeft.colors
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            AiBadge(showText = false)
            Text(stringResource(R.string.credits_label), style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
            if (credits != null) {
                com.snapdeft.core.designsystem.Badge(planLabel(credits.plan), filled = credits.plan != "free")
            }
        }
        when {
            credits == null -> Text(stringResource(R.string.credits_free_daily), style = MaterialTheme.typography.bodySmall, color = c.ink2)
            credits.unlimited -> Text(stringResource(R.string.credits_unlimited), style = MaterialTheme.typography.bodySmall, color = c.ink2)
            else -> {
                val fraction = credits.fraction ?: 0f
                androidx.compose.foundation.layout.Box(
                    Modifier.fillMaxWidth().height(8.dp).androidx_clip().background(c.line),
                ) {
                    androidx.compose.foundation.layout.Box(
                        Modifier.fillMaxWidth(fraction).height(8.dp).androidx_clip()
                            .background(androidx.compose.ui.graphics.Brush.horizontalGradient(c.gradient)),
                    )
                }
                Text(
                    stringResource(
                        if (credits.period == "month") R.string.credits_meter_month else R.string.credits_meter_day,
                        credits.used,
                        credits.limit ?: 0,
                    ),
                    style = MaterialTheme.typography.bodySmall,
                    color = c.ink2,
                )
            }
        }
    }
}

private fun Modifier.androidx_clip(): Modifier = this.then(Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(50)))

@Composable
internal fun planLabel(plan: String): String = stringResource(
    when (plan) {
        "plus" -> R.string.plan_plus
        "pro" -> R.string.plan_pro
        else -> R.string.plan_free
    },
)

@Composable
private fun currentLanguageLabel(): String {
    val tags = AppCompatDelegate.getApplicationLocales().toLanguageTags()
    return when {
        tags.startsWith("ar") -> stringResource(R.string.language_ar)
        tags.startsWith("en") -> stringResource(R.string.language_en)
        else -> stringResource(R.string.language_system)
    }
}

@Composable
private fun LanguageDialog(onDismiss: () -> Unit) {
    val options = listOf(
        "" to stringResource(R.string.language_system),
        "en" to stringResource(R.string.language_en),
        "ar" to stringResource(R.string.language_ar),
    )
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.settings_language)) },
        text = {
            Column {
                options.forEach { (tag, label) ->
                    SettingsRow(label, chevron = false, onClick = {
                        AppCompatDelegate.setApplicationLocales(
                            if (tag.isEmpty()) LocaleListCompat.getEmptyLocaleList() else LocaleListCompat.forLanguageTags(tag),
                        )
                        onDismiss()
                    })
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_close)) } },
    )
}

internal fun openUrl(context: android.content.Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}
