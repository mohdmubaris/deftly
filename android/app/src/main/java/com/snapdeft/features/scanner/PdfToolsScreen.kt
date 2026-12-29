package com.snapdeft.features.scanner

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.TextSnippet
import androidx.compose.material.icons.rounded.Compress
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Draw
import androidx.compose.material.icons.automirrored.rounded.MergeType
import androidx.compose.material.icons.automirrored.rounded.RotateRight
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.selection.selectable
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.BusyOverlay
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.SizeComparison
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.ui.AiFeature
import com.snapdeft.core.ui.SaveItem
import com.snapdeft.core.ui.rememberAiGate
import com.snapdeft.core.ui.rememberDocumentPicker
import com.snapdeft.core.ui.rememberFileSaver
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

private enum class CompressLevel(val dpi: Float, val quality: Float, val label: Int) {
    Light(150f, 0.75f, R.string.scanner_compress_light),
    Balanced(110f, 0.6f, R.string.scanner_compress_balanced),
    Strong(80f, 0.45f, R.string.scanner_compress_strong),
}

/**
 * PDF tools for one document: reorder, rotate, delete pages; merge, compress, sign; extract text;
 * ✦ chat; ✦ form auto-fill. Every edit writes a new work file and swaps it in via [onReplace].
 */
@Composable
fun PdfToolsScreen(
    file: File,
    name: String,
    onBack: () -> Unit,
    onReplace: (File) -> Unit,
    onChat: () -> Unit,
    onText: (String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val haptics = LocalHaptics.current
    val nav = LocalAppNavigator.current
    val saver = rememberFileSaver(ToolId.Scanner)
    val ai = rememberAiGate()
    var busy by remember { mutableStateOf<String?>(null) }
    var signing by remember { mutableStateOf(false) }
    var compressing by remember { mutableStateOf(false) }
    var compressed by remember { mutableStateOf<Pair<Long, File>?>(null) }
    var confirmDelete by remember { mutableStateOf<Int?>(null) }
    val pageCount by produceState(0, file) { value = withContext(Dispatchers.IO) { PdfThumbs.pageCount(file) } }

    val msgWorking = stringResource(R.string.scanner_working)
    val msgReading = stringResource(R.string.scanner_reading_text)
    val msgNoFields = stringResource(R.string.scanner_form_no_fields)
    val msgNoProfile = stringResource(R.string.scanner_form_no_profile)
    val msgAddDetails = stringResource(R.string.scanner_form_add_details)
    val msgNoText = stringResource(R.string.scanner_no_text)
    val msgSigned = stringResource(R.string.scanner_signed)

    fun work(label: String = msgWorking, block: suspend () -> Unit) {
        busy = label
        scope.launch {
            try {
                block()
            } catch (c: CancellationException) {
                throw c
            } catch (t: Throwable) {
                haptics.error()
                snackbar.showSnackbar(t.userMessage(context))
            } finally {
                busy = null
            }
        }
    }

    fun rebuild(transform: (List<PageRef>) -> List<PageRef>) = work {
        val order = transform(List(pageCount) { PageRef(it) })
        if (order.isEmpty()) return@work
        onReplace(PdfOps.rebuild(context, file, order, AppGraph.files.newWorkFile("edit", "pdf")))
        haptics.tick()
    }

    val mergePicker = rememberDocumentPicker(arrayOf("application/pdf"), multiple = true) { uris ->
        work {
            val others = uris.map { AppGraph.files.importToWork(it, "pdf") }
            onReplace(PdfOps.merge(context, listOf(file) + others, AppGraph.files.newWorkFile("merged", "pdf")))
            haptics.success()
        }
    }

    fun extractText() = work(msgReading) {
        var pages = PdfOps.pageTexts(context, file)
        if (pages.all { it.isBlank() }) pages = Ocr.pdfOnDevice(context, file)
        if (pages.all { it.isBlank() }) snackbar.showSnackbar(msgNoText) else onText(PageMarkers.join(pages))
    }

    fun fillForm() = work {
        val fields = PdfOps.formFields(context, file)
        if (fields.isEmpty()) {
            snackbar.showSnackbar(msgNoFields)
            return@work
        }
        val profile = AppGraph.settings.current().profile.toApiMap()
        if (profile.isEmpty()) {
            if (snackbar.showSnackbar(msgNoProfile, actionLabel = msgAddDetails) == SnackbarResult.ActionPerformed) nav.openSettings("profile")
            return@work
        }
        val values = try {
            AppGraph.api.formFill(fields, profile).values
        } catch (c: CancellationException) {
            throw c
        } catch (t: Throwable) {
            snackbar.showAiFailure(t, context, nav)
            return@work
        }
        val out = AppGraph.files.newWorkFile("filled", "pdf")
        val n = PdfOps.fillForm(context, file, values, out)
        onReplace(out)
        haptics.success()
        snackbar.showSnackbar(context.resources.getQuantityString(R.plurals.scanner_form_filled, n, n))
    }

    ToolScaffold(
        title = name.substringBeforeLast('.'),
        onBack = onBack,
        actions = {
            IconButton(onClick = { saver.share(listOf(SaveItem(file, name, "application/pdf"))) }) {
                Icon(Icons.Rounded.Share, stringResource(R.string.action_share))
            }
            IconButton(onClick = { saver.save(SaveItem(file, name, "application/pdf")) }) {
                Icon(Icons.Rounded.Save, stringResource(R.string.action_save))
            }
        },
    ) { p ->
        LazyVerticalGrid(
            columns = GridCells.Adaptive(150.dp),
            modifier = Modifier.fillMaxSize().padding(p).navigationBarsPadding(),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 32.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(pluralStringResource(R.plurals.scanner_pages, pageCount, pageCount), style = MaterialTheme.typography.titleMedium)
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        item { ToolChip(Icons.AutoMirrored.Rounded.MergeType, stringResource(R.string.scanner_merge)) { mergePicker.pick() } }
                        item { ToolChip(Icons.Rounded.Compress, stringResource(R.string.scanner_compress)) { compressing = true } }
                        item { ToolChip(Icons.Rounded.Draw, stringResource(R.string.scanner_sign)) { if (pageCount > 0) signing = true } }
                        item { ToolChip(Icons.AutoMirrored.Rounded.TextSnippet, stringResource(R.string.scanner_extract_text)) { extractText() } }
                    }
                    AiAction(stringResource(R.string.scanner_chat), stringResource(R.string.scanner_chat_desc)) {
                        ai.run(AiFeature.PdfChat) { onChat() }
                    }
                    AiAction(stringResource(R.string.scanner_form_fill), stringResource(R.string.scanner_form_fill_desc)) {
                        ai.run(AiFeature.FormFill) { fillForm() }
                    }
                    Text(stringResource(R.string.scanner_pages_hint), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
            }
            items(List(pageCount) { it }, key = { "$it-${file.name}" }) { i ->
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    PdfPageThumb(file, i, Modifier.fillMaxWidth())
                    Text("${i + 1}", style = MaterialTheme.typography.labelMedium, color = Snapdeft.colors.ink2, modifier = Modifier.padding(top = 4.dp))
                    Row {
                        IconButton(enabled = i > 0, onClick = {
                            rebuild { l -> l.toMutableList().apply { add(i - 1, removeAt(i)) } }
                        }) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, stringResource(R.string.scanner_move_earlier), Modifier.size(20.dp)) }
                        IconButton(onClick = {
                            rebuild { l -> l.mapIndexed { j, r -> if (j == i) r.copy(rotation = 90) else r } }
                        }) { Icon(Icons.AutoMirrored.Rounded.RotateRight, stringResource(R.string.scanner_rotate), Modifier.size(20.dp)) }
                        IconButton(enabled = pageCount > 1, onClick = { confirmDelete = i }) {
                            Icon(Icons.Rounded.Delete, stringResource(R.string.scanner_delete_page), Modifier.size(20.dp))
                        }
                        IconButton(enabled = i < pageCount - 1, onClick = {
                            rebuild { l -> l.toMutableList().apply { add(i + 1, removeAt(i)) } }
                        }) { Icon(Icons.AutoMirrored.Rounded.ArrowForward, stringResource(R.string.scanner_move_later), Modifier.size(20.dp)) }
                    }
                }
            }
        }
    }

    confirmDelete?.let { i ->
        AlertDialog(
            onDismissRequest = { confirmDelete = null },
            title = { Text(stringResource(R.string.scanner_delete_page_title, i + 1)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmDelete = null
                    rebuild { l -> l.filterIndexed { j, _ -> j != i } }
                }) { Text(stringResource(R.string.action_delete), color = Snapdeft.colors.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmDelete = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }

    if (signing) {
        SignatureDialog(pageCount, onDismiss = { signing = false }) { bmp, spot, page ->
            signing = false
            work {
                onReplace(PdfOps.stamp(context, file, page, bmp, spot.x, spot.y, 0.36f, AppGraph.files.newWorkFile("signed", "pdf")))
                haptics.success()
                snackbar.showSnackbar(msgSigned)
            }
        }
    }

    if (compressing) {
        var level by remember { mutableStateOf(CompressLevel.Balanced) }
        AlertDialog(
            onDismissRequest = { compressing = false },
            title = { Text(stringResource(R.string.scanner_compress)) },
            text = {
                Column {
                    Text(stringResource(R.string.scanner_compress_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                    CompressLevel.entries.forEach { l ->
                        Row(
                            Modifier.fillMaxWidth().selectable(level == l, role = Role.RadioButton) { level = l }.padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(selected = level == l, onClick = null)
                            Text(stringResource(l.label), modifier = Modifier.padding(start = 8.dp))
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    compressing = false
                    work {
                        val before = file.length()
                        val out = PdfOps.compress(context, file, AppGraph.files.newWorkFile("compressed", "pdf"), level.dpi, level.quality)
                        compressed = before to out
                    }
                }) { Text(stringResource(R.string.scanner_compress)) }
            },
            dismissButton = { TextButton(onClick = { compressing = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }

    compressed?.let { (before, out) ->
        AlertDialog(
            onDismissRequest = { compressed = null },
            title = { Text(stringResource(R.string.scanner_compress_done)) },
            text = { SizeComparison(before, out.length()) },
            confirmButton = {
                TextButton(onClick = { compressed = null; if (out.length() < before) onReplace(out) }) {
                    Text(stringResource(if (out.length() < before) R.string.scanner_compress_keep else R.string.action_ok))
                }
            },
            dismissButton = { TextButton(onClick = { compressed = null }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }

    busy?.let { BusyOverlay(it) }
}

@Composable
private fun ToolChip(icon: ImageVector, label: String, onClick: () -> Unit) {
    AssistChip(onClick = onClick, label = { Text(label) }, leadingIcon = { Icon(icon, null, Modifier.size(18.dp)) })
}

@Suppress("unused")
@Composable
private fun AiChipLabel(label: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label)
        AiBadge(showText = false)
    }
}
