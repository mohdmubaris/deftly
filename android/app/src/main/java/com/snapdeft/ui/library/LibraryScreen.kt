package com.snapdeft.ui.library

import android.text.format.DateUtils
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Audiotrack
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.data.CodeEntity
import com.snapdeft.core.data.FileKind
import com.snapdeft.core.data.LibraryItemEntity
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientIconTile
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.files.FileSize
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId
import com.snapdeft.ui.shell.LocalBottomBarPadding
import kotlinx.coroutines.launch

private enum class Filter(val id: String, val label: Int) {
    All("all", R.string.filter_all), Pdfs("pdf", R.string.filter_pdfs), Images("image", R.string.filter_images),
    Videos("video", R.string.filter_videos), Audio("audio", R.string.filter_audio), Codes("codes", R.string.filter_codes),
}

/** Library: everything Snapdeft has saved, with search, filters, notes, rename, share and delete. */
@Composable
fun LibraryScreen(initialFilter: String?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val nav = LocalAppNavigator.current
    val snackbar = LocalSnackbarHostState.current
    val bottom = LocalBottomBarPadding.current
    val items by AppGraph.library.items.collectAsState(initial = emptyList())
    val codes by AppGraph.library.codes.collectAsState(initial = emptyList())
    var filter by remember { mutableStateOf(Filter.entries.firstOrNull { it.id == initialFilter } ?: Filter.All) }
    var query by remember { mutableStateOf("") }
    var noteFor by remember { mutableStateOf<LibraryItemEntity?>(null) }
    var renameFor by remember { mutableStateOf<LibraryItemEntity?>(null) }
    var deleteFor by remember { mutableStateOf<LibraryItemEntity?>(null) }
    val missing = stringResource(R.string.library_missing)
    val noApp = stringResource(R.string.error_no_app_to_open)
    val deletedMsg = stringResource(R.string.library_deleted)

    val q = query.trim().lowercase()
    val shownItems = items.filter { (filter == Filter.All || it.kind == filter.id) && (q.isEmpty() || q in it.title.lowercase() || q in it.note.orEmpty().lowercase()) }
    val shownCodes = codes.filter { q.isEmpty() || q in it.content.lowercase() || q in it.note.orEmpty().lowercase() }

    LazyColumn(
        Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = bottom.calculateBottomPadding() + 24.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item { Text(stringResource(R.string.library_title), style = MaterialTheme.typography.displaySmall) }
        item {
            OutlinedTextField(
                query, { query = it },
                placeholder = { Text(stringResource(R.string.library_search_hint)) },
                leadingIcon = { Icon(Icons.Rounded.Search, null) },
                singleLine = true,
                shape = MaterialTheme.shapes.extraLarge,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(Filter.entries) { f -> FilterChip(selected = f == filter, onClick = { filter = f }, label = { Text(stringResource(f.label)) }) }
            }
        }
        if (filter == Filter.Codes) {
            if (shownCodes.isEmpty()) item { EmptyState(Icons.Rounded.QrCode2, stringResource(R.string.library_codes_empty)) }
            items(shownCodes, key = { "c${it.id}" }) { code ->
                CodeRow(code, onOpen = { nav.openTool(ToolId.Qr, ToolActions.build(ToolActions.CODE, code.id.toString())) })
            }
        } else {
            if (items.isEmpty()) {
                item { EmptyState(Icons.Rounded.Description, stringResource(R.string.library_empty_title), stringResource(R.string.library_empty_body), actionText = stringResource(R.string.home_scan_cta), onAction = { nav.openTool(ToolId.Scanner, ToolActions.SCAN) }) }
            } else if (shownItems.isEmpty()) {
                item { Text(stringResource(R.string.library_no_results), color = Snapdeft.colors.ink2, modifier = Modifier.padding(16.dp)) }
            }
            items(shownItems, key = { it.id }) { item ->
                ItemRow(
                    item,
                    onOpen = {
                        if (!AppGraph.files.exists(item.uri)) {
                            scope.launch { snackbar.showSnackbar(missing) }
                        } else {
                            runCatching { context.startActivity(AppGraph.files.viewIntent(item.uri.toUri(), item.mime)) }
                                .onFailure { scope.launch { snackbar.showSnackbar(noApp) } }
                        }
                    },
                    onShare = { runCatching { context.startActivity(AppGraph.files.shareIntent(listOf(item.uri.toUri()), item.mime)) } },
                    onNote = { noteFor = item },
                    onRename = { renameFor = item },
                    onDelete = { deleteFor = item },
                    onChat = if (item.kind == FileKind.Pdf.id) { { nav.openToolWith(ToolId.Scanner, listOf(item.uri.toUri()), ToolActions.CHAT) } } else null,
                )
            }
        }
    }

    noteFor?.let { item ->
        TextDialog(stringResource(R.string.library_note_title), item.note.orEmpty(), stringResource(R.string.library_note_hint), onDismiss = { noteFor = null }) { text ->
            scope.launch { AppGraph.library.setNote(item.id, text) }; noteFor = null
        }
    }
    renameFor?.let { item ->
        TextDialog(stringResource(R.string.library_rename_title), item.title, null, onDismiss = { renameFor = null }) { text ->
            if (text.isNotBlank()) scope.launch { AppGraph.library.rename(item, text.trim()) }; renameFor = null
        }
    }
    deleteFor?.let { item ->
        AlertDialog(
            onDismissRequest = { deleteFor = null },
            title = { Text(stringResource(R.string.library_delete_title)) },
            text = { Text(stringResource(R.string.library_delete_body)) },
            confirmButton = {
                TextButton(onClick = {
                    deleteFor = null
                    scope.launch { AppGraph.library.delete(item); snackbar.showSnackbar(deletedMsg) }
                }) { Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) }
            },
            dismissButton = { TextButton(onClick = { deleteFor = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}

@Composable
private fun ItemRow(
    item: LibraryItemEntity,
    onOpen: () -> Unit,
    onShare: () -> Unit,
    onNote: () -> Unit,
    onRename: () -> Unit,
    onDelete: () -> Unit,
    onChat: (() -> Unit)?,
) {
    var menu by remember { mutableStateOf(false) }
    val icon = when (FileKind.fromId(item.kind)) {
        FileKind.Pdf -> Icons.Rounded.PictureAsPdf
        FileKind.Image -> Icons.Rounded.Image
        FileKind.Video -> Icons.Rounded.Movie
        FileKind.Audio -> Icons.Rounded.Audiotrack
        FileKind.Code -> Icons.Rounded.QrCode2
        FileKind.Document -> Icons.Rounded.Description
    }
    SnapdeftCard(Modifier.fillMaxWidth(), onClick = onOpen, contentPadding = PaddingValues(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            GradientIconTile(icon, size = 44.dp)
            Column(Modifier.weight(1f)) {
                Text(item.title, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    "${FileSize.format(item.sizeBytes)} · ${DateUtils.getRelativeTimeSpanString(item.createdAt)} · ${item.locationLabel}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Snapdeft.colors.ink2,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                item.note?.let { Text(it, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis) }
            }
            IconButton(onClick = { menu = true }) {
                Icon(Icons.Rounded.MoreVert, stringResource(R.string.action_more))
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    DropdownMenuItem({ Text(stringResource(R.string.action_share)) }, { menu = false; onShare() })
                    if (onChat != null) {
                        DropdownMenuItem(
                            { Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) { Text(stringResource(R.string.library_chat_pdf)); com.snapdeft.core.designsystem.AiBadge() } },
                            { menu = false; onChat() },
                        )
                    }
                    DropdownMenuItem({ Text(stringResource(if (item.note == null) R.string.action_add_note else R.string.action_edit_note)) }, { menu = false; onNote() })
                    DropdownMenuItem({ Text(stringResource(R.string.action_rename)) }, { menu = false; onRename() })
                    DropdownMenuItem({ Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) }, { menu = false; onDelete() })
                }
            }
        }
    }
}

@Composable
private fun CodeRow(code: CodeEntity, onOpen: () -> Unit) {
    SnapdeftCard(Modifier.fillMaxWidth(), onClick = onOpen, contentPadding = PaddingValues(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            GradientIconTile(Icons.Rounded.QrCode2, size = 44.dp)
            Column(Modifier.weight(1f)) {
                Text(code.content, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    "${stringResource(if (code.generated) R.string.code_generated else R.string.code_scanned)} · ${DateUtils.getRelativeTimeSpanString(code.createdAt)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Snapdeft.colors.ink2,
                )
                code.note?.let { Text(it, style = MaterialTheme.typography.bodySmall, maxLines = 1) }
            }
            if (code.favourite) Icon(Icons.Rounded.Star, null, tint = Snapdeft.colors.accent)
        }
    }
}

@Composable
private fun TextDialog(title: String, initial: String, hint: String?, onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var text by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = { OutlinedTextField(text, { text = it }, placeholder = hint?.let { { Text(it) } }, modifier = Modifier.fillMaxWidth()) },
        confirmButton = { TextButton(onClick = { onSave(text) }) { Text(stringResource(R.string.action_save)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}
