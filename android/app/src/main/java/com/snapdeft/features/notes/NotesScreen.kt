package com.snapdeft.features.notes

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.staggeredgrid.LazyVerticalStaggeredGrid
import androidx.compose.foundation.lazy.staggeredgrid.StaggeredGridCells
import androidx.compose.foundation.lazy.staggeredgrid.StaggeredGridItemSpan
import androidx.compose.foundation.lazy.staggeredgrid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Notes
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.PushPin
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.snapdeft.R
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.haptics.LocalHaptics
import kotlinx.coroutines.launch

private enum class NotesTab { Notes, Todos }

/**
 * Notes & To-dos. [action]: "todos", "new_todo", "new_note", "note:<id>", "todo:<id>", "voice".
 * Everything is stored on the device (Room); backups go through SAF only.
 */
@Composable
fun NotesScreen(action: String?, onBack: () -> Unit) {
    val repo = NotesGraph.repo
    val notes by repo.notes.collectAsState(initial = emptyList())
    val todos by repo.todos.collectAsState(initial = emptyList())
    var tab by rememberSaveable {
        mutableStateOf(if (action == "todos" || action == "new_todo" || action == "voice" || action?.startsWith("todo:") == true) NotesTab.Todos else NotesTab.Notes)
    }
    var editingNote by remember { mutableStateOf<NoteEntity?>(null) }
    var editingTodo by remember { mutableStateOf<TodoEntity?>(null) }
    var settingsOpen by remember { mutableStateOf(false) }
    var voiceOpen by remember { mutableStateOf(false) }

    LaunchedEffect(action) {
        when {
            action == "new_note" -> editingNote = NoteEntity()
            action == "new_todo" -> editingTodo = TodoEntity(title = "")
            action == "voice" -> voiceOpen = true
            action?.startsWith("note:") == true -> action.removePrefix("note:").toLongOrNull()?.let { repo.note(it) }?.let { editingNote = it }
            action?.startsWith("todo:") == true -> action.removePrefix("todo:").toLongOrNull()?.let { repo.todo(it) }?.let { editingTodo = it }
        }
    }

    ToolScaffold(
        title = stringResource(R.string.tool_notes),
        onBack = onBack,
        actions = {
            IconButton(onClick = { settingsOpen = true }) { Icon(Icons.Rounded.Settings, stringResource(R.string.notes_settings)) }
        },
        floatingActionButton = {
            if (tab == NotesTab.Notes) {
                ExtendedFloatingActionButton(
                    onClick = { editingNote = NoteEntity() },
                    icon = { Icon(Icons.Rounded.Add, null) },
                    text = { Text(stringResource(R.string.notes_new_note)) },
                    containerColor = Snapdeft.colors.accent,
                    contentColor = Snapdeft.colors.onAccent,
                )
            } else {
                ExtendedFloatingActionButton(
                    onClick = { editingTodo = TodoEntity(title = "") },
                    icon = { Icon(Icons.Rounded.Add, null) },
                    text = { Text(stringResource(R.string.notes_new_todo)) },
                    containerColor = Snapdeft.colors.accent,
                    contentColor = Snapdeft.colors.onAccent,
                )
            }
        },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p)) {
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp)) {
                SegmentedButton(tab == NotesTab.Notes, { tab = NotesTab.Notes }, SegmentedButtonDefaults.itemShape(0, 2)) {
                    Text(stringResource(R.string.notes_tab_notes))
                }
                SegmentedButton(tab == NotesTab.Todos, { tab = NotesTab.Todos }, SegmentedButtonDefaults.itemShape(1, 2)) {
                    Text(stringResource(R.string.notes_tab_todos))
                }
            }
            when (tab) {
                NotesTab.Notes -> NotesTabContent(notes, onOpen = { editingNote = it })
                NotesTab.Todos -> TodosTabContent(todos, onOpen = { editingTodo = it }, onVoice = { voiceOpen = true })
            }
        }
    }

    editingNote?.let { NoteEditorSheet(it, onDismiss = { editingNote = null }) }
    editingTodo?.let { TodoEditorSheet(it, all = todos, onDismiss = { editingTodo = null }) }
    if (settingsOpen) NotesSettingsSheet(onDismiss = { settingsOpen = false })
    if (voiceOpen) VoiceTodoSheet(onDismiss = { voiceOpen = false })
}

// ---------------------------------------------------------------- Notes tab

@Composable
private fun NotesTabContent(notes: List<NoteEntity>, onOpen: (NoteEntity) -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    var tag by rememberSaveable { mutableStateOf<String?>(null) }
    val allTags = remember(notes) { notes.flatMap { it.tagList() }.distinct().sorted() }
    val q = query.trim().lowercase()
    val shown = notes.filter { n ->
        (tag == null || tag in n.tagList()) &&
            (q.isEmpty() || q in n.title.lowercase() || q in n.body.lowercase() || n.items().any { q in it.text.lowercase() } || n.tagList().any { q in it })
    }
    LazyVerticalStaggeredGrid(
        columns = StaggeredGridCells.Fixed(2),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 4.dp, bottom = 96.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalItemSpacing = 12.dp,
        modifier = Modifier.fillMaxSize(),
    ) {
        item(span = StaggeredGridItemSpan.FullLine) {
            OutlinedTextField(
                query, { query = it },
                placeholder = { Text(stringResource(R.string.notes_search_hint)) },
                leadingIcon = { Icon(Icons.Rounded.Search, null) },
                singleLine = true,
                shape = RoundedCornerShape(28.dp),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (allTags.isNotEmpty()) {
            item(span = StaggeredGridItemSpan.FullLine) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { FilterChip(selected = tag == null, onClick = { tag = null }, label = { Text(stringResource(R.string.notes_all_tags)) }) }
                    items(allTags) { t -> FilterChip(selected = tag == t, onClick = { tag = if (tag == t) null else t }, label = { Text("#$t") }) }
                }
            }
        }
        if (notes.isEmpty()) {
            item(span = StaggeredGridItemSpan.FullLine) {
                Column(Modifier.fillMaxWidth().padding(top = 48.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    FlatIconTile(Icons.AutoMirrored.Rounded.Notes, size = 64.dp)
                    Text(stringResource(R.string.notes_empty_title), style = MaterialTheme.typography.titleLarge)
                    Text(stringResource(R.string.notes_empty_body), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
                }
            }
        } else if (shown.isEmpty()) {
            item(span = StaggeredGridItemSpan.FullLine) {
                Text(stringResource(R.string.notes_no_results), color = Snapdeft.colors.ink2, modifier = Modifier.padding(16.dp))
            }
        }
        items(shown, key = { it.id }) { note -> NoteCard(note) { onOpen(note) } }
    }
}

@Composable
private fun NoteCard(note: NoteEntity, onClick: () -> Unit) {
    val dark = Snapdeft.colors.dark
    Surface(onClick = onClick, shape = RoundedCornerShape(24.dp), color = Color(NoteColors.of(note.color, dark)), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                if (note.title.isNotBlank()) {
                    Text(
                        note.title,
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                } else {
                    Spacer(Modifier.weight(1f))
                }
                if (note.pinned) Icon(Icons.Rounded.PushPin, stringResource(R.string.notes_pinned), Modifier.size(16.dp), tint = Snapdeft.colors.accent)
            }
            if (note.isChecklist) {
                val items = note.items()
                items.take(6).forEach { item ->
                    Text(
                        (if (item.done) "☑ " else "☐ ") + item.text,
                        style = MaterialTheme.typography.bodySmall.copy(textDecoration = if (item.done) TextDecoration.LineThrough else null),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (items.size > 6) Text("+${items.size - 6}", style = MaterialTheme.typography.labelSmall, color = Snapdeft.colors.ink2)
            } else if (note.body.isNotBlank()) {
                Text(note.body, style = MaterialTheme.typography.bodySmall, maxLines = 8, overflow = TextOverflow.Ellipsis)
            }
            if (note.tags.isNotBlank()) {
                Text(note.tagList().joinToString(" ") { "#$it" }, style = MaterialTheme.typography.labelSmall, color = Snapdeft.colors.ink2, maxLines = 1)
            }
        }
    }
}

// ---------------------------------------------------------------- Note editor

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NoteEditorSheet(initial: NoteEntity, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    val haptics = LocalHaptics.current
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var title by remember { mutableStateOf(initial.title) }
    var body by remember { mutableStateOf(initial.body) }
    var color by remember { mutableStateOf(initial.color) }
    var pinned by remember { mutableStateOf(initial.pinned) }
    var tags by remember { mutableStateOf(initial.tagList().joinToString(", ")) }
    var isChecklist by remember { mutableStateOf(initial.isChecklist) }
    val items = remember { mutableStateListOf<ChecklistItem>().apply { addAll(initial.items()) } }
    var newItem by remember { mutableStateOf("") }

    fun save() {
        val hasContent = title.isNotBlank() || body.isNotBlank() || items.isNotEmpty()
        if (!hasContent) { onDismiss(); return }
        val cleanTags = tags.split(',', '#', ' ').map { it.trim().lowercase() }.filter { it.isNotEmpty() }.distinct().joinToString(",")
        val finalItems = if (newItem.isNotBlank()) items + ChecklistItem(newItem.trim()) else items.toList()
        scope.launch {
            repo().saveNote(
                initial.copy(
                    title = title.trim(), body = if (isChecklist) "" else body, color = color, pinned = pinned, tags = cleanTags,
                    isChecklist = isChecklist, checklist = NotesJson.items(if (isChecklist) finalItems else emptyList()),
                ),
            )
            haptics.confirm()
            onDismiss()
        }
    }

    ModalBottomSheet(onDismissRequest = { save() }, sheetState = sheet, containerColor = Color(NoteColors.of(color, Snapdeft.colors.dark))) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).imePadding().navigationBarsPadding().padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                NoteColors.all.forEach { (key, light, darkC) ->
                    val c = Color(if (Snapdeft.colors.dark) darkC else light)
                    Box(
                        Modifier.padding(end = 8.dp).size(28.dp).clip(CircleShape).background(c)
                            .border(if (key == color) 3.dp else 1.dp, if (key == color) Snapdeft.colors.accent else Snapdeft.colors.line, CircleShape)
                            .clickable { color = key }
                            .semantics { contentDescription = key },
                    )
                }
                Spacer(Modifier.weight(1f))
                IconButton(onClick = { pinned = !pinned; haptics.tick() }) {
                    Icon(if (pinned) Icons.Rounded.PushPin else Icons.Outlined.PushPin, stringResource(if (pinned) R.string.notes_unpin else R.string.notes_pin), tint = if (pinned) Snapdeft.colors.accent else MaterialTheme.colorScheme.onSurface)
                }
                IconButton(onClick = {
                    if (!isChecklist) {
                        items.clear(); items.addAll(body.lines().map { it.trim().removePrefix("-").trim() }.filter { it.isNotEmpty() }.map { ChecklistItem(it) })
                    } else {
                        body = items.joinToString("\n") { it.text }
                    }
                    isChecklist = !isChecklist
                }) {
                    Icon(if (isChecklist) Icons.AutoMirrored.Rounded.Notes else Icons.Rounded.Checklist, stringResource(if (isChecklist) R.string.notes_as_text else R.string.notes_as_checklist))
                }
                if (initial.id != 0L) {
                    IconButton(onClick = { scope.launch { repo().deleteNote(initial.id); onDismiss() } }) {
                        Icon(Icons.Rounded.Delete, stringResource(R.string.action_delete), tint = Snapdeft.colors.danger)
                    }
                }
            }
            PlainField(title, { title = it }, stringResource(R.string.notes_title_hint), MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.SemiBold), singleLine = true)
            if (isChecklist) {
                items.forEachIndexed { i, item ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(item.done, { items[i] = item.copy(done = it); haptics.tick() })
                        PlainField(item.text, { items[i] = item.copy(text = it) }, "", MaterialTheme.typography.bodyLarge, Modifier.weight(1f), singleLine = true)
                        IconButton(onClick = { items.removeAt(i) }) { Icon(Icons.Rounded.Close, stringResource(R.string.action_delete)) }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Add, null, Modifier.padding(12.dp))
                    PlainField(newItem, { newItem = it }, stringResource(R.string.notes_add_item), MaterialTheme.typography.bodyLarge, Modifier.weight(1f), singleLine = true)
                    TextButton(enabled = newItem.isNotBlank(), onClick = { items.add(ChecklistItem(newItem.trim())); newItem = "" }) { Text(stringResource(R.string.notes_add)) }
                }
            } else {
                PlainField(body, { body = it }, stringResource(R.string.notes_body_hint), MaterialTheme.typography.bodyLarge, Modifier.height(220.dp))
            }
            OutlinedTextField(tags, { tags = it }, label = { Text(stringResource(R.string.notes_tags)) }, placeholder = { Text(stringResource(R.string.notes_tags_hint)) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            FlowRow(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                TextButton(onClick = { save() }) { Text(stringResource(R.string.action_done)) }
            }
        }
    }
}

/** Borderless text field that sits on the pastel sheet. */
@Composable
internal fun PlainField(
    value: String,
    onChange: (String) -> Unit,
    hint: String,
    style: androidx.compose.ui.text.TextStyle,
    modifier: Modifier = Modifier.fillMaxWidth(),
    singleLine: Boolean = false,
) {
    TextField(
        value = value,
        onValueChange = onChange,
        placeholder = { Text(hint, style = style) },
        textStyle = style,
        singleLine = singleLine,
        modifier = modifier,
        colors = TextFieldDefaults.colors(
            focusedContainerColor = Color.Transparent,
            unfocusedContainerColor = Color.Transparent,
            focusedIndicatorColor = Color.Transparent,
            unfocusedIndicatorColor = Color.Transparent,
        ),
    )
}

internal fun repo() = NotesGraph.repo

/** Notes tool colour (design v3: flat solid tile, white line icon). */
internal val NotesToolColor = Color(0xFF8A6200)

@Composable
internal fun FlatIconTile(icon: androidx.compose.ui.graphics.vector.ImageVector, size: androidx.compose.ui.unit.Dp = 40.dp, color: Color = NotesToolColor) {
    Box(Modifier.size(size).clip(RoundedCornerShape(size * 0.28f)).background(color), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = null, tint = Color.White, modifier = Modifier.size(size * 0.55f))
    }
}
