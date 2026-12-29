package com.snapdeft.features.notes

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.text.format.DateFormat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.core.content.IntentCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.snapdeft.R
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.ui.rememberPermissionRequester
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.launch
import java.text.DateFormatSymbols
import java.util.Calendar

/** Tool settings: daily digest, tone, exact alarms, and SAF backup / restore. */
@Composable
internal fun NotesSettingsSheet(onDismiss: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val prefs = remember { NotesPrefs(context) }
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var dailyEnabled by remember { mutableStateOf(prefs.dailyEnabled) }
    var hour by remember { mutableIntStateOf(prefs.dailyHour) }
    var minute by remember { mutableIntStateOf(prefs.dailyMinute) }
    var weekdays by remember { mutableIntStateOf(prefs.weekdays) }
    var toneKey by remember { mutableStateOf(prefs.toneKey) }
    var systemTitle by remember { mutableStateOf(prefs.systemToneTitle) }
    var pickTime by remember { mutableStateOf(false) }
    var exactOk by remember { mutableStateOf(NotesReminders.canExact(context)) }
    var player by remember { mutableStateOf<MediaPlayer?>(null) }

    // Re-check exact-alarm access when returning from system settings.
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_RESUME) {
                val now = NotesReminders.canExact(context)
                if (now && !exactOk) scope.launch { repo().rescheduleAll() }
                exactOk = now
            }
        }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs); player?.release() }
    }

    val notifPermission = rememberPermissionRequester(
        permission = Manifest.permission.POST_NOTIFICATIONS,
        rationaleTitle = R.string.notes_notif_rationale_title,
        rationaleBody = R.string.notes_notif_rationale_body,
        icon = Icons.Rounded.Notifications,
    )

    fun applyDaily() {
        prefs.dailyEnabled = dailyEnabled; prefs.dailyHour = hour; prefs.dailyMinute = minute; prefs.weekdays = weekdays
        NotesReminders.scheduleDaily(context)
    }

    fun setTone(key: String) {
        toneKey = key
        prefs.toneKey = key
        NotesReminders.ensureChannel(context)
    }

    val ringtonePicker = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode != Activity.RESULT_OK) return@rememberLauncherForActivityResult
        val uri = result.data?.let { IntentCompat.getParcelableExtra(it, RingtoneManager.EXTRA_RINGTONE_PICKED_URI, Uri::class.java) }
        if (uri == null) {
            setTone("default")
        } else {
            prefs.systemToneUri = uri.toString()
            val title = runCatching { RingtoneManager.getRingtone(context, uri)?.getTitle(context) }.getOrNull()
            prefs.systemToneTitle = title
            systemTitle = title
            setTone("system")
        }
    }

    val resources = LocalResources.current
    val exportedMsg = stringResource(R.string.notes_backup_done)
    val exporter = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) scope.launch {
            runCatching { repo().exportTo(uri) }
                .onSuccess { snackbar.showSnackbar(exportedMsg) }
                .onFailure { snackbar.showSnackbar(it.userMessage(context)) }
        }
    }
    val importer = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            runCatching { repo().importFrom(uri) }
                .onSuccess { snackbar.showSnackbar(resources.getQuantityString(R.plurals.notes_restored, it, it)) }
                .onFailure { snackbar.showSnackbar(resources.getString(R.string.notes_restore_failed)) }
        }
    }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheet) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).navigationBarsPadding().padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(stringResource(R.string.notes_settings), style = MaterialTheme.typography.titleLarge)

            // ---- Daily digest
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.notes_daily), style = MaterialTheme.typography.bodyLarge)
                    Text(stringResource(R.string.notes_daily_desc), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
                Switch(dailyEnabled, { on ->
                    dailyEnabled = on
                    applyDaily()
                    if (on && Build.VERSION.SDK_INT >= 33) notifPermission.request { }
                })
            }
            if (dailyEnabled) {
                val cal = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, hour); set(Calendar.MINUTE, minute) }
                OutlinedButton(onClick = { pickTime = true }) {
                    Text(stringResource(R.string.notes_daily_at, DateFormat.getTimeFormat(context).format(cal.time)))
                }
                val names = remember { DateFormatSymbols.getInstance().shortWeekdays }
                val first = remember { Calendar.getInstance().firstDayOfWeek }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    (0 until 7).map { (first - 1 + it) % 7 + 1 }.forEach { day ->
                        val bit = 1 shl (day - 1)
                        FilterChip(
                            selected = weekdays and bit != 0,
                            onClick = { weekdays = weekdays xor bit; applyDaily() },
                            label = { Text(names[day]) },
                        )
                    }
                }
            }

            HorizontalDivider(color = Snapdeft.colors.line)

            // ---- Tone
            Text(stringResource(R.string.notes_tone), style = MaterialTheme.typography.titleSmall)
            val toneOptions = listOf("default" to stringResource(R.string.notes_tone_default)) +
                (1..6).map { "bundled_$it" to stringResource(R.string.notes_tone_n, it) }
            toneOptions.forEach { (key, label) ->
                Row(
                    Modifier.fillMaxWidth().selectable(toneKey == key, role = Role.RadioButton) { setTone(key) },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    RadioButton(toneKey == key, null)
                    Text(label, Modifier.weight(1f).padding(start = 8.dp))
                    if (key.startsWith("bundled_")) {
                        IconButton(onClick = {
                            player?.release()
                            val res = NotesReminders.bundledTones[key.removePrefix("bundled_").toInt() - 1]
                            player = MediaPlayer.create(context, res)?.apply { start() }
                        }) { Icon(Icons.Rounded.PlayArrow, stringResource(R.string.notes_tone_preview)) }
                    }
                }
            }
            Row(
                Modifier.fillMaxWidth().selectable(toneKey == "system", role = Role.RadioButton) {
                    ringtonePicker.launch(
                        Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
                            .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_NOTIFICATION)
                            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
                            .putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, NotesReminders.toneUri(context)),
                    )
                },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                RadioButton(toneKey == "system", null)
                Column(Modifier.weight(1f).padding(start = 8.dp)) {
                    Text(stringResource(R.string.notes_tone_system))
                    if (toneKey == "system" && systemTitle != null) Text(systemTitle.orEmpty(), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
            }

            HorizontalDivider(color = Snapdeft.colors.line)

            // ---- Exact alarms (API 31+)
            if (Build.VERSION.SDK_INT >= 31) {
                Text(stringResource(R.string.notes_exact_title), style = MaterialTheme.typography.titleSmall)
                Text(
                    stringResource(if (exactOk) R.string.notes_exact_on else R.string.notes_exact_off),
                    style = MaterialTheme.typography.bodySmall,
                    color = Snapdeft.colors.ink2,
                )
                if (!exactOk) {
                    OutlinedButton(onClick = {
                        NotesReminders.exactAlarmSettingsIntent(context)?.let { runCatching { context.startActivity(it) } }
                    }) { Text(stringResource(R.string.notes_exact_allow)) }
                }
                HorizontalDivider(color = Snapdeft.colors.line)
            }

            // ---- Backup
            Text(stringResource(R.string.notes_backup), style = MaterialTheme.typography.titleSmall)
            Text(stringResource(R.string.notes_backup_desc), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { exporter.launch("snapdeft-notes-${java.time.LocalDate.now()}.json") }) { Text(stringResource(R.string.notes_backup_export)) }
                OutlinedButton(onClick = { importer.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }) { Text(stringResource(R.string.notes_backup_import)) }
            }
        }
    }

    if (pickTime) {
        val state = rememberTimePickerState(initialHour = hour, initialMinute = minute, is24Hour = DateFormat.is24HourFormat(context))
        AlertDialog(
            onDismissRequest = { pickTime = false },
            text = { TimePicker(state) },
            confirmButton = {
                TextButton(onClick = { hour = state.hour; minute = state.minute; pickTime = false; applyDaily() }) { Text(stringResource(R.string.action_ok)) }
            },
            dismissButton = { TextButton(onClick = { pickTime = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}
