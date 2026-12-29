package com.snapdeft.features.notes

import android.Manifest
import android.os.Build
import android.text.format.DateFormat
import android.text.format.DateUtils
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Event
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.TaskAlt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.snapdeft.R
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.ui.rememberPermissionRequester
import kotlinx.coroutines.launch
import java.util.Calendar
import java.util.TimeZone

// ---------------------------------------------------------------- To-dos tab

@Composable
internal fun TodosTabContent(todos: List<TodoEntity>, onOpen: (TodoEntity) -> Unit, onVoice: () -> Unit) {
    val scope = rememberCoroutineScope()
    val haptics = LocalHaptics.current
    var showDone by rememberSaveable { mutableStateOf(false) }
    val parents = todos.filter { it.parentId == null }
    val children = todos.filter { it.parentId != null }.groupBy { it.parentId }
    val endToday = DueDates.endOfToday()
    val open = parents.filter { !it.done }
    val today = open.filter { it.dueAt != null && it.dueAt < endToday }
    val upcoming = open.filter { it.dueAt != null && it.dueAt >= endToday }
    val someday = open.filter { it.dueAt == null }
    val done = parents.filter { it.done }.sortedByDescending { it.doneAt ?: 0 }

    fun toggle(t: TodoEntity) {
        haptics.tick()
        scope.launch { repo().setDone(t.id, !t.done) }
    }

    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 4.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        item { VoiceCard(onVoice) }
        if (parents.isEmpty()) {
            item {
                Column(Modifier.fillMaxWidth().padding(top = 40.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    FlatIconTile(Icons.Rounded.TaskAlt, size = 64.dp)
                    Text(stringResource(R.string.notes_todos_empty_title), style = MaterialTheme.typography.titleLarge)
                    Text(stringResource(R.string.notes_todos_empty_body), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
                }
            }
        }
        fun section(title: Int, list: List<TodoEntity>) {
            if (list.isEmpty()) return
            item(key = "h$title") { SectionTitle(stringResource(title), list.size) }
            items(list, key = { it.id }) { t -> TodoRow(t, children[t.id].orEmpty(), onClick = { onOpen(t) }, onToggle = { toggle(t) }) }
        }
        section(R.string.notes_section_today, today)
        section(R.string.notes_section_upcoming, upcoming)
        section(R.string.notes_section_someday, someday)
        if (done.isNotEmpty()) {
            item(key = "done") {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    SectionTitle(stringResource(R.string.notes_section_done), done.size, Modifier.weight(1f))
                    IconButton(onClick = { showDone = !showDone }) {
                        Icon(if (showDone) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, stringResource(if (showDone) R.string.notes_hide_done else R.string.notes_show_done))
                    }
                }
            }
            if (showDone) items(done, key = { it.id }) { t -> TodoRow(t, children[t.id].orEmpty(), onClick = { onOpen(t) }, onToggle = { toggle(t) }) }
        }
    }
}

@Composable
private fun SectionTitle(text: String, count: Int, modifier: Modifier = Modifier) {
    Text("$text · $count", style = MaterialTheme.typography.titleSmall, color = Snapdeft.colors.ink2, modifier = modifier.padding(top = 12.dp, bottom = 2.dp))
}

@Composable
private fun VoiceCard(onVoice: () -> Unit) {
    Surface(
        onClick = onVoice,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, Snapdeft.colors.line),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            FlatIconTile(Icons.Rounded.Mic, size = 40.dp)
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(stringResource(R.string.notes_voice_title), style = MaterialTheme.typography.titleSmall)
                    AiBadge()
                }
                Text(stringResource(R.string.notes_voice_card_body), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            }
        }
    }
}

internal fun priorityColor(p: Int): Color = when (p) {
    Priority.HIGH -> Color(0xFFC8283A)
    Priority.LOW -> Color(0xFF78726A)
    else -> Color(0xFFB9480F)
}

@Composable
internal fun dueLabel(todo: TodoEntity): String? {
    val due = todo.dueAt ?: return null
    val context = LocalContext.current
    val flags = DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_ABBREV_MONTH or DateUtils.FORMAT_NO_YEAR or
        (if (todo.hasTime) DateUtils.FORMAT_SHOW_TIME else 0)
    val day = DueDates.startOfDay(due)
    val today = DueDates.startOfDay()
    val dayText = when (day) {
        today -> stringResource(R.string.notes_today)
        today + DateUtils.DAY_IN_MILLIS -> stringResource(R.string.notes_tomorrow)
        else -> DateUtils.formatDateTime(context, due, flags and DateUtils.FORMAT_SHOW_TIME.inv())
    }
    return if (todo.hasTime) "$dayText, ${DateFormat.getTimeFormat(context).format(due)}" else dayText
}

@Composable
private fun TodoRow(todo: TodoEntity, subtasks: List<TodoEntity>, onClick: () -> Unit, onToggle: () -> Unit) {
    val overdue = !todo.done && todo.dueAt != null && (DueDates.reminderAt(todo) ?: 0) < System.currentTimeMillis()
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, Snapdeft.colors.line),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(start = 4.dp, end = 14.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(todo.done, { onToggle() })
            Column(Modifier.weight(1f)) {
                Text(
                    todo.title,
                    style = MaterialTheme.typography.bodyLarge.copy(textDecoration = if (todo.done) TextDecoration.LineThrough else null),
                    color = if (todo.done) Snapdeft.colors.ink2 else MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                val meta = listOfNotNull(
                    dueLabel(todo),
                    if (subtasks.isNotEmpty()) "${subtasks.count { it.done }}/${subtasks.size}" else null,
                ).joinToString(" · ")
                if (meta.isNotEmpty()) {
                    Text(meta, style = MaterialTheme.typography.bodySmall, color = if (overdue) Snapdeft.colors.danger else Snapdeft.colors.ink2)
                }
            }
            if (todo.priority != Priority.MEDIUM || !todo.done) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(priorityColor(todo.priority)))
            }
        }
    }
}

// ---------------------------------------------------------------- To-do editor

@Composable
internal fun TodoEditorSheet(initial: TodoEntity, all: List<TodoEntity>, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val haptics = LocalHaptics.current
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var title by remember { mutableStateOf(initial.title) }
    var notes by remember { mutableStateOf(initial.notes) }
    var dueAt by remember { mutableStateOf(initial.dueAt) }
    var hasTime by remember { mutableStateOf(initial.hasTime) }
    var priority by remember { mutableStateOf(initial.priority) }
    var remind by remember { mutableStateOf(initial.remind) }
    var pickDate by remember { mutableStateOf(false) }
    var pickTime by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val existingSubs = remember(all) { all.filter { it.parentId == initial.id && initial.id != 0L } }
    val newSubs = remember { mutableStateListOf<String>() }
    var subText by remember { mutableStateOf("") }
    val notifPermission = rememberPermissionRequester(
        permission = Manifest.permission.POST_NOTIFICATIONS,
        rationaleTitle = R.string.notes_notif_rationale_title,
        rationaleBody = R.string.notes_notif_rationale_body,
        icon = Icons.Rounded.Notifications,
    )

    fun save() {
        if (title.isBlank()) { onDismiss(); return }
        val todo = initial.copy(title = title.trim(), notes = notes.trim(), dueAt = dueAt, hasTime = hasTime && dueAt != null, priority = priority, remind = remind)
        val pending = newSubs.toList() + listOfNotNull(subText.trim().takeIf { it.isNotEmpty() })
        scope.launch {
            val id = repo().saveTodo(todo)
            pending.forEach { repo().saveTodo(TodoEntity(title = it, parentId = id, remind = false)) }
            haptics.confirm()
            onDismiss()
        }
        if (dueAt != null && remind && Build.VERSION.SDK_INT >= 33) notifPermission.request { }
    }

    ModalBottomSheet(onDismissRequest = { save() }, sheetState = sheet) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).imePadding().navigationBarsPadding().padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            OutlinedTextField(title, { title = it }, label = { Text(stringResource(R.string.notes_todo_title)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(notes, { notes = it }, label = { Text(stringResource(R.string.notes_todo_notes)) }, minLines = 2, modifier = Modifier.fillMaxWidth())

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                val label = if (dueAt == null) stringResource(R.string.notes_no_due) else dueLabel(initial.copy(dueAt = dueAt, hasTime = hasTime)).orEmpty()
                TextButton(onClick = { pickDate = true }) {
                    Icon(Icons.Rounded.Event, null, Modifier.size(18.dp)); Spacer(Modifier.size(6.dp)); Text(label)
                }
                if (dueAt != null) {
                    TextButton(onClick = { pickTime = true }) {
                        Icon(Icons.Rounded.Schedule, null, Modifier.size(18.dp)); Spacer(Modifier.size(6.dp))
                        Text(stringResource(if (hasTime) R.string.notes_change_time else R.string.notes_add_time))
                    }
                    IconButton(onClick = { dueAt = null; hasTime = false }) { Icon(Icons.Rounded.Close, stringResource(R.string.notes_clear_due)) }
                }
            }

            Text(stringResource(R.string.notes_priority), style = MaterialTheme.typography.labelLarge)
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                listOf(Priority.LOW to R.string.notes_priority_low, Priority.MEDIUM to R.string.notes_priority_medium, Priority.HIGH to R.string.notes_priority_high)
                    .forEachIndexed { i, (p, label) ->
                        SegmentedButton(priority == p, { priority = p }, SegmentedButtonDefaults.itemShape(i, 3)) { Text(stringResource(label)) }
                    }
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.notes_remind_me), style = MaterialTheme.typography.bodyLarge)
                    if (remind && dueAt != null && !NotesReminders.canExact(context)) {
                        Text(stringResource(R.string.notes_inexact_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                    }
                }
                Switch(remind, { remind = it })
            }

            Text(stringResource(R.string.notes_subtasks), style = MaterialTheme.typography.labelLarge)
            existingSubs.forEach { sub ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(sub.done, { scope.launch { repo().setDone(sub.id, it) } })
                    Text(sub.title, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium.copy(textDecoration = if (sub.done) TextDecoration.LineThrough else null))
                    IconButton(onClick = { scope.launch { repo().deleteTodo(sub.id) } }) { Icon(Icons.Rounded.Close, stringResource(R.string.action_delete)) }
                }
            }
            newSubs.forEachIndexed { i, s ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(false, null)
                    Text(s, Modifier.weight(1f))
                    IconButton(onClick = { newSubs.removeAt(i) }) { Icon(Icons.Rounded.Close, stringResource(R.string.action_delete)) }
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(subText, { subText = it }, placeholder = { Text(stringResource(R.string.notes_add_subtask)) }, singleLine = true, modifier = Modifier.weight(1f))
                IconButton(enabled = subText.isNotBlank(), onClick = { newSubs.add(subText.trim()); subText = "" }) { Icon(Icons.Rounded.Add, stringResource(R.string.notes_add)) }
            }

            HorizontalDivider(color = Snapdeft.colors.line)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                if (initial.id != 0L) {
                    TextButton(onClick = { confirmDelete = true }) { Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) }
                } else {
                    Spacer(Modifier.size(1.dp))
                }
                TextButton(onClick = { save() }) { Text(stringResource(R.string.action_save), fontWeight = FontWeight.Medium) }
            }
        }
    }

    if (pickDate) {
        val state = rememberDatePickerState(initialSelectedDateMillis = (dueAt ?: System.currentTimeMillis()).let { utcMidnightFor(it) })
        DatePickerDialog(
            onDismissRequest = { pickDate = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { utc ->
                        val local = localMidnightFromUtc(utc)
                        val time = if (hasTime && dueAt != null) (dueAt!! - DueDates.startOfDay(dueAt!!)) else 0L
                        dueAt = local + time
                    }
                    pickDate = false
                }) { Text(stringResource(R.string.action_ok)) }
            },
            dismissButton = { TextButton(onClick = { pickDate = false }) { Text(stringResource(R.string.action_cancel)) } },
        ) { DatePicker(state) }
    }
    if (pickTime) {
        val cal = Calendar.getInstance().apply { timeInMillis = dueAt ?: System.currentTimeMillis() }
        val state = rememberTimePickerState(
            initialHour = if (hasTime) cal.get(Calendar.HOUR_OF_DAY) else 9,
            initialMinute = if (hasTime) cal.get(Calendar.MINUTE) else 0,
            is24Hour = DateFormat.is24HourFormat(context),
        )
        AlertDialog(
            onDismissRequest = { pickTime = false },
            text = { TimePicker(state) },
            confirmButton = {
                TextButton(onClick = {
                    val day = DueDates.startOfDay(dueAt ?: System.currentTimeMillis())
                    dueAt = day + (state.hour * 60L + state.minute) * 60_000L
                    hasTime = true
                    pickTime = false
                }) { Text(stringResource(R.string.action_ok)) }
            },
            dismissButton = { TextButton(onClick = { pickTime = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text(stringResource(R.string.notes_delete_todo_title)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmDelete = false
                    scope.launch { repo().deleteTodo(initial.id); onDismiss() }
                }) { Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}

/** M3 DatePicker works in UTC midnights; convert to/from the device's local day. */
private fun utcMidnightFor(local: Long): Long {
    val c = Calendar.getInstance().apply { timeInMillis = local }
    return Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
        clear(); set(c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH))
    }.timeInMillis
}

private fun localMidnightFromUtc(utc: Long): Long {
    val u = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = utc }
    return Calendar.getInstance().apply {
        clear(); set(u.get(Calendar.YEAR), u.get(Calendar.MONTH), u.get(Calendar.DAY_OF_MONTH))
    }.timeInMillis
}
