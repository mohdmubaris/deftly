package com.snapdeft.ui.more

import android.Manifest
import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Palette
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Animation
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CleaningServices
import androidx.compose.material.icons.rounded.Colorize
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.TaskAlt
import androidx.compose.material.icons.rounded.Wallpaper
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.BuildConfig
import com.snapdeft.R
import com.snapdeft.core.auth.AuthState
import com.snapdeft.core.designsystem.AccentChoice
import com.snapdeft.core.designsystem.AccentPreset
import com.snapdeft.core.designsystem.Appearance
import com.snapdeft.core.designsystem.ColorMath
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.SnapdeftLogo
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.SecondaryButton
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.designsystem.signatureColors
import com.snapdeft.core.files.FileSize
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.settings.AppSettings
import com.snapdeft.core.settings.SaveLocation
import com.snapdeft.core.settings.UserProfile
import com.snapdeft.core.ui.hasPermission
import com.snapdeft.core.ui.rememberPermissionRequester
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
private fun SettingsPage(title: String, onBack: () -> Unit, content: @Composable () -> Unit) {
    ToolScaffold(title = title, onBack = onBack) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).navigationBarsPadding().padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) { content() }
    }
}

// ---------------------------------------------------------------- Appearance

private val accentNames = mapOf(
    AccentPreset.Crimson to R.string.accent_crimson,
    AccentPreset.Ruby to R.string.accent_ruby,
    AccentPreset.Coral to R.string.accent_coral,
    AccentPreset.Sunset to R.string.accent_sunset,
    AccentPreset.Amber to R.string.accent_amber,
    AccentPreset.Mint to R.string.accent_mint,
    AccentPreset.Ocean to R.string.accent_ocean,
    AccentPreset.Iris to R.string.accent_iris,
    AccentPreset.Graphite to R.string.accent_graphite,
)

@Composable
fun AppearanceScreen(settings: AppSettings, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    val nav = LocalAppNavigator.current
    val auth by AppGraph.auth.state.collectAsState()
    val signedIn = auth is AuthState.SignedIn
    var picker by remember { mutableStateOf(false) }

    SettingsPage(stringResource(R.string.appearance_title), onBack) {
        SettingsGroup(stringResource(R.string.appearance_mode)) {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(12.dp)) {
                val modes = listOf(
                    Appearance.System to R.string.appearance_system,
                    Appearance.Light to R.string.appearance_light,
                    Appearance.Dark to R.string.appearance_dark,
                )
                modes.forEachIndexed { i, (mode, label) ->
                    SegmentedButton(
                        selected = settings.appearance == mode,
                        onClick = { scope.launch { AppGraph.settings.setAppearance(mode) } },
                        shape = SegmentedButtonDefaults.itemShape(i, modes.size),
                    ) { Text(stringResource(label)) }
                }
            }
        }

        // DESIGN.md: the theme colour picker is shown only when signed in.
        SettingsGroup(stringResource(R.string.appearance_colour)) {
            if (!signedIn) {
                Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    IconTile(Icons.Rounded.Palette, size = 40.dp)
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.appearance_colour_sign_in), style = MaterialTheme.typography.bodyMedium)
                    }
                }
                Box(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp)) {
                    SecondaryButton(stringResource(R.string.auth_sign_in), { nav.openSignIn() }, Modifier.fillMaxWidth())
                }
            } else {
                FlowRow(
                    Modifier.padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    AccentPreset.entries.forEach { preset ->
                        Swatch(
                            color = Color(preset.hex),
                            selected = settings.accent.id == preset.id,
                            label = stringResource(accentNames.getValue(preset)),
                        ) { scope.launch { AppGraph.settings.setAccent(preset.id) } }
                    }
                    Swatch(
                        color = settings.accent.customHex?.let { ColorMath.parseHex(it) }?.let(::Color) ?: Color.Gray,
                        selected = settings.accent.isCustom,
                        label = stringResource(R.string.appearance_custom),
                        icon = true,
                    ) { picker = true }
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    SettingsDivider()
                    SettingsSwitch(
                        stringResource(R.string.appearance_dynamic),
                        settings.accent.isDynamic,
                        { on -> scope.launch { AppGraph.settings.setAccent(if (on) AccentChoice.DYNAMIC else AccentPreset.Default.id) } },
                        subtitle = stringResource(R.string.appearance_dynamic_desc),
                        icon = Icons.Rounded.Wallpaper,
                    )
                }
            }
        }

        SettingsGroup(null, Modifier.padding(top = 12.dp)) {
            SettingsSwitch(
                stringResource(R.string.appearance_reduce_motion),
                settings.reduceMotion,
                { v -> scope.launch { AppGraph.settings.setReduceMotion(v) } },
                subtitle = stringResource(R.string.appearance_reduce_motion_desc),
                icon = Icons.Rounded.Animation,
            )
        }

        Text(stringResource(R.string.appearance_preview), style = MaterialTheme.typography.labelMedium, color = Snapdeft.colors.ink2, modifier = Modifier.padding(start = 16.dp, top = 16.dp, bottom = 6.dp))
        SnapdeftCard(Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                SnapdeftLogo(size = 48.dp)
                GradientButton(stringResource(R.string.picker_sample_button), {}, Modifier.weight(1f), height = 48.dp)
            }
        }
    }

    if (picker) {
        ColorPickerDialog(
            initial = settings.accent.customHex ?: ColorMath.toHex(AccentPreset.Default.hex),
            onDismiss = { picker = false },
            onPick = { hex -> picker = false; scope.launch { AppGraph.settings.setCustomAccent(hex) } },
        )
    }
}

@Composable
private fun Swatch(color: Color, selected: Boolean, label: String, icon: Boolean = false, onClick: () -> Unit) {
    val stops = signatureColors(color)
    Box(
        Modifier
            .size(48.dp)
            .clip(CircleShape)
            .background(androidx.compose.ui.graphics.Brush.linearGradient(stops))
            .then(if (selected) Modifier.border(3.dp, MaterialTheme.colorScheme.onBackground, CircleShape) else Modifier)
            .selectable(selected = selected, role = Role.RadioButton, onClick = onClick)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        when {
            selected -> androidx.compose.material3.Icon(Icons.Rounded.Check, null, tint = Color.White)
            icon -> androidx.compose.material3.Icon(Icons.Rounded.Colorize, null, tint = Color.White)
        }
    }
}

// ---------------------------------------------------------------- Storage

@Composable
fun StorageScreen(settings: AppSettings, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    var used by remember { mutableLongStateOf(0L) }
    var temp by remember { mutableLongStateOf(0L) }
    var tick by remember { mutableStateOf(0) }
    val cleared = stringResource(R.string.storage_cleared)
    LaunchedEffect(tick) {
        withContext(Dispatchers.IO) {
            used = AppGraph.files.appStorageBytes()
            temp = AppGraph.files.workBytes()
        }
    }
    SettingsPage(stringResource(R.string.storage_title), onBack) {
        SettingsGroup(stringResource(R.string.storage_default_location)) {
            listOf(
                SaveLocation.Ask to (R.string.storage_ask to R.string.storage_ask_desc),
                SaveLocation.AppStorage to (R.string.storage_app to R.string.storage_app_desc),
                SaveLocation.Shared to (R.string.storage_shared to R.string.storage_shared_desc),
            ).forEach { (loc, labels) ->
                Row(
                    Modifier.fillMaxWidth()
                        .selectable(settings.saveLocation == loc, role = Role.RadioButton) { scope.launch { AppGraph.settings.setSaveLocation(loc) } }
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RadioButton(selected = settings.saveLocation == loc, onClick = null)
                    Column(Modifier.padding(start = 8.dp)) {
                        Text(stringResource(labels.first), style = MaterialTheme.typography.bodyLarge)
                        Text(stringResource(labels.second), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                    }
                }
            }
        }
        SettingsGroup(null, Modifier.padding(top = 12.dp)) {
            SettingsRow(stringResource(R.string.storage_used), trailing = { Text(FileSize.format(used)) }, icon = Icons.Rounded.Download)
            SettingsDivider()
            SettingsRow(
                stringResource(R.string.storage_clear_temp),
                subtitle = stringResource(R.string.storage_temp, FileSize.format(temp)),
                icon = Icons.Rounded.CleaningServices,
                chevron = false,
                onClick = {
                    scope.launch {
                        withContext(Dispatchers.IO) { AppGraph.files.clearWork() }
                        tick++
                        snackbar.showSnackbar(cleared)
                    }
                },
            )
        }
        Text(stringResource(R.string.storage_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2, modifier = Modifier.padding(16.dp))
    }
}

// ---------------------------------------------------------------- Profile (for AI form-fill)

@Composable
fun ProfileScreen(settings: AppSettings, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    var p by remember(settings.profile) { mutableStateOf(settings.profile) }
    val saved = stringResource(R.string.profile_saved)
    SettingsPage(stringResource(R.string.settings_profile), onBack) {
        InfoBanner(stringResource(R.string.profile_note))
        Spacer(Modifier.height(8.dp))
        @Composable
        fun field(label: Int, value: String, type: KeyboardType = KeyboardType.Text, set: (UserProfile, String) -> UserProfile) {
            OutlinedTextField(
                value = value,
                onValueChange = { p = set(p, it) },
                label = { Text(stringResource(label)) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = type),
                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
            )
        }
        field(R.string.profile_full_name, p.fullName) { u, v -> u.copy(fullName = v) }
        field(R.string.profile_email, p.email, KeyboardType.Email) { u, v -> u.copy(email = v) }
        field(R.string.profile_phone, p.phone, KeyboardType.Phone) { u, v -> u.copy(phone = v) }
        field(R.string.profile_address, p.address) { u, v -> u.copy(address = v) }
        field(R.string.profile_city, p.city) { u, v -> u.copy(city = v) }
        field(R.string.profile_country, p.country) { u, v -> u.copy(country = v) }
        field(R.string.profile_nationality, p.nationality) { u, v -> u.copy(nationality = v) }
        field(R.string.profile_dob, p.dateOfBirth) { u, v -> u.copy(dateOfBirth = v) }
        field(R.string.profile_company, p.company) { u, v -> u.copy(company = v) }
        field(R.string.profile_job_title, p.jobTitle) { u, v -> u.copy(jobTitle = v) }
        Spacer(Modifier.height(12.dp))
        GradientButton(stringResource(R.string.action_save), {
            scope.launch { AppGraph.settings.setProfile(p); snackbar.showSnackbar(saved) }
        }, Modifier.fillMaxWidth())
    }
}

// ---------------------------------------------------------------- Notifications

@Composable
fun NotificationsScreen(settings: AppSettings, onBack: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var granted by remember { mutableStateOf(notificationsGranted(context)) }
    val requester = rememberPermissionRequester(
        permission = Manifest.permission.POST_NOTIFICATIONS,
        rationaleTitle = R.string.permission_notifications_title,
        rationaleBody = R.string.permission_notifications_body,
        icon = Icons.Rounded.Campaign,
    )
    SettingsPage(stringResource(R.string.settings_notifications), onBack) {
        if (!granted) {
            InfoBanner(
                stringResource(R.string.notif_permission_off),
                actionText = stringResource(R.string.notif_allow),
                onAction = {
                    if (Build.VERSION.SDK_INT >= 33) requester.request { granted = true } else openNotificationSettings(context)
                },
            )
            Spacer(Modifier.height(8.dp))
        }
        SettingsGroup(null) {
            SettingsSwitch(
                stringResource(R.string.notif_tasks),
                settings.taskNotifications,
                { v -> scope.launch { AppGraph.settings.setTaskNotifications(v) } },
                subtitle = stringResource(R.string.notif_tasks_desc),
                icon = Icons.Rounded.TaskAlt,
            )
            SettingsDivider()
            SettingsSwitch(
                stringResource(R.string.notif_announcements),
                settings.announcements,
                { v ->
                    scope.launch {
                        AppGraph.settings.setAnnouncements(v)
                        if (v) AppGraph.push.registerIfPossible() else AppGraph.push.unregister()
                    }
                },
                subtitle = stringResource(R.string.notif_announcements_desc),
                icon = Icons.Rounded.Campaign,
            )
            SettingsDivider()
            SettingsRow(stringResource(R.string.notif_system), onClick = { openNotificationSettings(context) })
        }
    }
}

internal fun notificationsGranted(context: android.content.Context): Boolean =
    if (Build.VERSION.SDK_INT >= 33) context.hasPermission(Manifest.permission.POST_NOTIFICATIONS)
    else androidx.core.app.NotificationManagerCompat.from(context).areNotificationsEnabled()

internal fun openNotificationSettings(context: android.content.Context) {
    runCatching {
        context.startActivity(
            android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
        )
    }
}

// ---------------------------------------------------------------- About

@Composable
fun AboutScreen(onBack: () -> Unit) {
    val nav = LocalAppNavigator.current
    SettingsPage(stringResource(R.string.settings_about), onBack) {
        Column(Modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SnapdeftLogo(size = 88.dp)
            Text(stringResource(R.string.app_name), style = MaterialTheme.typography.headlineMedium)
            Text(stringResource(R.string.about_version, BuildConfig.VERSION_NAME), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
        }
        SnapdeftCard(Modifier.fillMaxWidth()) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconTile(Icons.Rounded.Lock, size = 44.dp)
                Text(stringResource(R.string.about_privacy_promise), style = MaterialTheme.typography.bodyMedium)
            }
        }
        SettingsGroup(null, Modifier.padding(top = 12.dp)) {
            SettingsRow(stringResource(R.string.settings_privacy), onClick = { nav.openWeb("/privacy") })
            SettingsDivider()
            SettingsRow(stringResource(R.string.settings_terms), onClick = { nav.openWeb("/terms") })
        }
        Text(stringResource(R.string.about_licences), style = MaterialTheme.typography.labelMedium, color = Snapdeft.colors.ink2, modifier = Modifier.padding(start = 16.dp, top = 16.dp, bottom = 6.dp))
        SnapdeftCard(Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.about_oss_credit), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
        }
        Text(
            stringResource(R.string.legal_operator),
            style = MaterialTheme.typography.bodySmall,
            color = Snapdeft.colors.ink2,
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
        )
        Text(
            stringResource(R.string.about_made_with),
            style = MaterialTheme.typography.bodySmall,
            color = Snapdeft.colors.ink2,
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp).clickable { nav.openWeb("/") },
        )
    }
}

@Suppress("unused")
private val keepPadding = PaddingValues(0.dp)
