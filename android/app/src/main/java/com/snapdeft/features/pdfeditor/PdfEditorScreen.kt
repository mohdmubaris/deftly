package com.snapdeft.features.pdfeditor

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.Undo
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Draw
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.Highlight
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.OpenWith
import androidx.compose.material.icons.rounded.PanTool
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.RotateRight
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.TextFields
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.BusyOverlay
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.OutlineButton
import com.snapdeft.core.designsystem.SecondaryButton
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.ui.MediaKind
import com.snapdeft.core.ui.SaveItem
import com.snapdeft.core.ui.rememberDocumentPicker
import com.snapdeft.core.ui.rememberFileSaver
import com.snapdeft.core.ui.rememberMediaPicker
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.min

private const val MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

private val PenColors = listOf(0xFF1C1A17.toInt(), 0xFF2357D6.toInt(), 0xFFC8283A.toInt(), 0xFF0B7A5A.toInt())
private val HighlighterColors = listOf(0xFFFFD400.toInt(), 0xFF7CE38B.toInt(), 0xFFFF8FB1.toInt(), 0xFF8EC5FF.toInt())

private data class TextEdit(val pageKey: Long, val at: Pt?, val existing: Annotation.Text?)

/**
 * PDF Studio: view, draw, highlight, sign, add text, reorder / rotate / delete / merge pages and
 * save a new PDF. Opens PDFs (picker, Library, share, "Open in Snapdeft"), builds a PDF from photos,
 * and shows Word files as read-only text. Everything runs on the device.
 */
@Composable
fun PdfEditorScreen(action: String?, onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val haptics = LocalHaptics.current
    val saver = rememberFileSaver(ToolId.PdfEditor)
    val session = remember { PdfSession() }
    DisposableEffect(session) { onDispose { session.close() } }

    var busy by remember { mutableStateOf<String?>(null) }
    var docx by remember { mutableStateOf<Pair<String, List<String>>?>(null) }
    var pagesMode by remember { mutableStateOf(false) }
    var tool by remember { mutableStateOf(EditTool.View) }
    var penColor by remember { mutableStateOf(PenColors[0]) }
    var hlColor by remember { mutableStateOf(HighlighterColors[0]) }
    var penWidth by remember { mutableFloatStateOf(0.006f) }
    var selectedId by remember { mutableStateOf<Long?>(null) }
    var textEdit by remember { mutableStateOf<TextEdit?>(null) }
    var signaturesOpen by remember { mutableStateOf(false) }
    var signature by remember { mutableStateOf<File?>(null) }
    var confirmLeave by remember { mutableStateOf(false) }

    val msgLoading = stringResource(R.string.pdfeditor_loading)
    val msgBuilding = stringResource(R.string.pdfeditor_building)
    val msgSaving = stringResource(R.string.pdfeditor_saving)
    val msgOpenFailed = stringResource(R.string.pdfeditor_open_failed)
    val msgSaveFailed = stringResource(R.string.pdfeditor_save_failed)
    val msgUnsupported = stringResource(R.string.pdfeditor_unsupported)
    val msgMerged = stringResource(R.string.pdfeditor_merged)
    val msgLastPage = stringResource(R.string.pdfeditor_last_page)
    val editedSuffix = stringResource(R.string.pdfeditor_edited_suffix)

    fun open(uris: List<Uri>, merge: Boolean = false) {
        if (uris.isEmpty()) return
        scope.launch {
            busy = msgLoading
            try {
                val files = AppGraph.files
                val images = mutableListOf<File>()
                var added = false
                for (uri in uris) {
                    val name = files.displayName(uri) ?: "document.pdf"
                    val mime = files.mimeOf(uri) ?: files.mimeFromName(name).orEmpty()
                    when {
                        mime == "application/pdf" || name.endsWith(".pdf", true) -> {
                            session.addPdf(files.importToWork(uri, "pdf"), name)
                            added = true
                        }
                        mime.startsWith("image/") -> images += files.importToWork(uri, "jpg")
                        mime == MIME_DOCX || name.endsWith(".docx", true) -> if (!merge && !session.isOpen) {
                            val f = files.importToWork(uri, "docx")
                            docx = name to withContext(Dispatchers.IO) { DocxText.extract(f) }
                        }
                        else -> snackbar.showSnackbar(msgUnsupported)
                    }
                }
                if (images.isNotEmpty()) {
                    busy = msgBuilding
                    val pdf = ImagesToPdf.build(context, images, files.newWorkFile("photos", "pdf"))
                    session.addPdf(pdf, files.suggestedName("Snapdeft PDF", "pdf"))
                    added = true
                }
                if (added && merge) snackbar.showSnackbar(msgMerged)
            } catch (e: CancellationException) {
                throw e
            } catch (_: Throwable) {
                snackbar.showSnackbar(msgOpenFailed)
            } finally {
                busy = null
            }
        }
    }

    suspend fun export(): File = PdfWriter.write(context, session.sources, session.pages, AppGraph.files.newWorkFile("pdf-studio", "pdf"))

    fun outputName() = "${session.title.ifBlank { "Snapdeft PDF" }} ($editedSuffix).pdf"

    fun save(share: Boolean) {
        scope.launch {
            busy = msgSaving
            val out = runCatching { export() }.getOrNull()
            busy = null
            if (out == null) {
                haptics.error()
                snackbar.showSnackbar(msgSaveFailed)
                return@launch
            }
            val item = SaveItem(out, outputName(), "application/pdf")
            if (share) {
                saver.share(listOf(item))
            } else {
                saver.save(item) { session.markSaved(); haptics.success() }
            }
        }
    }

    val pdfPicker = rememberDocumentPicker(arrayOf("application/pdf"), multiple = false) { open(it) }
    val mergePicker = rememberDocumentPicker(arrayOf("application/pdf", "image/*"), multiple = true) { open(it, merge = true) }
    val photoPicker = rememberMediaPicker(MediaKind.Images, multiple = true) { open(it) }
    val docxPicker = rememberDocumentPicker(arrayOf(MIME_DOCX), multiple = false) { open(it) }

    LaunchedEffect(Unit) {
        val handed = AppGraph.inbox.takeFiles(ToolId.PdfEditor).toMutableList()
        ToolActions.argument(action)?.let { arg -> runCatching { Uri.parse(arg) }.getOrNull()?.let { handed += it } }
        if (handed.isNotEmpty()) open(handed)
    }

    BackHandler(enabled = pagesMode || session.dirty || docx != null) {
        when {
            pagesMode -> pagesMode = false
            session.dirty -> confirmLeave = true
            else -> onBack()
        }
    }

    val currentRef = session.pages.getOrNull(session.current)
    val selected = currentRef?.annotations?.firstOrNull { it.id == selectedId }

    ToolScaffold(
        title = when {
            docx != null -> docx!!.first
            session.isOpen -> session.title
            else -> stringResource(R.string.tool_pdf_editor)
        },
        onBack = {
            when {
                pagesMode -> pagesMode = false
                session.dirty -> confirmLeave = true
                else -> onBack()
            }
        },
        actions = {
            if (session.isOpen) {
                IconToggleButton(checked = pagesMode, onCheckedChange = { pagesMode = it }) {
                    Icon(Icons.Rounded.GridView, stringResource(R.string.pdfeditor_pages))
                }
                IconButton(onClick = { save(share = true) }) { Icon(Icons.Rounded.Share, stringResource(R.string.pdfeditor_share)) }
                IconButton(onClick = { save(share = false) }) { Icon(Icons.Rounded.Save, stringResource(R.string.pdfeditor_save)) }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when {
                docx != null -> DocxView(docx!!.second)
                !session.isOpen -> EmptyStart(
                    onPdf = { pdfPicker.pick() },
                    onPhotos = { photoPicker.pick() },
                    onDocx = { docxPicker.pick() },
                )
                pagesMode -> PagesGrid(
                    session = session,
                    onOpenPage = { session.current = it; pagesMode = false },
                    onMerge = { mergePicker.pick() },
                    onDeleteBlocked = { scope.launch { snackbar.showSnackbar(msgLastPage) } },
                )
                currentRef != null -> Column(Modifier.fillMaxSize()) {
                    Text(
                        when (tool) {
                            EditTool.View -> stringResource(R.string.pdfeditor_page_of, session.current + 1, session.pages.size)
                            EditTool.Pen, EditTool.Highlighter -> stringResource(R.string.pdfeditor_hint_pen)
                            EditTool.Text -> stringResource(R.string.pdfeditor_hint_text)
                            EditTool.Signature -> stringResource(R.string.pdfeditor_hint_signature)
                            EditTool.Select -> stringResource(R.string.pdfeditor_hint_select)
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = Snapdeft.colors.ink2,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 4.dp),
                    )
                    Box(Modifier.weight(1f).fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
                        PageView(
                            session = session,
                            ref = currentRef,
                            tool = tool,
                            inkColor = if (tool == EditTool.Highlighter) hlColor else penColor,
                            inkWidth = if (tool == EditTool.Highlighter) penWidth * 3.5f else penWidth,
                            selectedId = selectedId,
                            onSelect = { selectedId = it },
                            onText = { at -> textEdit = TextEdit(currentRef.key, at, null) },
                            onPlaceSignature = { at ->
                                val f = signature
                                if (f == null) {
                                    signaturesOpen = true
                                } else {
                                    val a = Annotation.Signature(PdfIds.next(), f, SignatureStore.aspect(f), at.x, at.y, 0.35f)
                                    session.updateAnnotations(currentRef.key) { it + a }
                                    selectedId = a.id
                                    tool = EditTool.Select
                                    haptics.tick()
                                }
                            },
                        )
                        Row(Modifier.align(Alignment.BottomCenter).padding(8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            SmallRoundButton(Icons.AutoMirrored.Rounded.ArrowBack, stringResource(R.string.pdfeditor_prev), enabled = session.current > 0) {
                                session.current -= 1; selectedId = null
                            }
                            SmallRoundButton(Icons.AutoMirrored.Rounded.ArrowForward, stringResource(R.string.pdfeditor_next), enabled = session.current < session.pages.lastIndex) {
                                session.current += 1; selectedId = null
                            }
                        }
                    }
                    ThumbStrip(session) { session.current = it; selectedId = null }
                    ToolOptions(
                        tool = tool,
                        penColor = if (tool == EditTool.Highlighter) hlColor else penColor,
                        colors = if (tool == EditTool.Highlighter) HighlighterColors else PenColors,
                        onColor = { if (tool == EditTool.Highlighter) hlColor = it else penColor = it },
                        width = penWidth,
                        onWidth = { penWidth = it },
                        selected = selected,
                        onDelete = {
                            val id = selectedId
                            session.updateAnnotations(currentRef.key) { list -> list.filterNot { it.id == id } }
                            selectedId = null
                        },
                        onResize = { factor ->
                            val id = selectedId
                            session.updateAnnotations(currentRef.key) { list ->
                                list.map {
                                    when {
                                        it.id != id -> it
                                        it is Annotation.Signature -> it.copy(w = (it.w * factor).coerceIn(0.05f, 1f))
                                        it is Annotation.Text -> it.copy(size = (it.size * factor).coerceIn(0.012f, 0.2f))
                                        else -> it
                                    }
                                }
                            }
                        },
                        onEditText = { (selected as? Annotation.Text)?.let { textEdit = TextEdit(currentRef.key, null, it) } },
                    )
                    ToolBar(
                        tool = tool,
                        canUndo = session.canUndo,
                        onTool = { t ->
                            tool = t
                            if (t != EditTool.Select) selectedId = null
                            if (t == EditTool.Signature && signature == null) signaturesOpen = true
                        },
                        onSignatures = { signaturesOpen = true },
                        onUndo = { session.undo(); selectedId = null },
                    )
                }
            }
            busy?.let { BusyOverlay(it) }
        }
    }

    textEdit?.let { edit ->
        TextDialog(
            initial = edit.existing,
            onDismiss = { textEdit = null },
            onDone = { text, size, color ->
                textEdit = null
                if (text.isBlank()) return@TextDialog
                session.updateAnnotations(edit.pageKey) { list ->
                    if (edit.existing != null) {
                        list.map { if (it.id == edit.existing.id) edit.existing.copy(text = text, size = size, color = color) else it }
                    } else {
                        val at = edit.at ?: Pt(0.1f, 0.1f)
                        list + Annotation.Text(PdfIds.next(), text, at.x, at.y, size, color)
                    }
                }
            },
        )
    }

    if (signaturesOpen) {
        SignatureSheet(
            context = context,
            onDismiss = { signaturesOpen = false },
            onChoose = { f ->
                signature = f
                tool = EditTool.Signature
                signaturesOpen = false
            },
            onDeleted = { f -> if (signature == f) signature = null },
        )
    }

    if (confirmLeave) {
        AlertDialog(
            onDismissRequest = { confirmLeave = false },
            title = { Text(stringResource(R.string.pdfeditor_discard_title)) },
            text = { Text(stringResource(R.string.pdfeditor_discard_body)) },
            confirmButton = {
                TextButton(onClick = { confirmLeave = false; onBack() }) {
                    Text(stringResource(R.string.pdfeditor_discard), color = Snapdeft.colors.danger)
                }
            },
            dismissButton = { TextButton(onClick = { confirmLeave = false }) { Text(stringResource(R.string.action_cancel)) } },
        )
    }
}

@Composable
private fun EmptyStart(onPdf: () -> Unit, onPhotos: () -> Unit, onDocx: () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        EmptyState(
            icon = Icons.Rounded.PictureAsPdf,
            title = stringResource(R.string.pdfeditor_empty_title),
            body = stringResource(R.string.pdfeditor_empty_body),
        )
        GradientButton(stringResource(R.string.pdfeditor_open_pdf), onPdf, Modifier.fillMaxWidth(), icon = Icons.Rounded.PictureAsPdf)
        Spacer(Modifier.height(10.dp))
        SecondaryButton(stringResource(R.string.pdfeditor_from_images), onPhotos, Modifier.fillMaxWidth(), icon = Icons.Rounded.Image)
        Spacer(Modifier.height(10.dp))
        OutlineButton(stringResource(R.string.pdfeditor_open_docx), onDocx, Modifier.fillMaxWidth(), icon = Icons.Rounded.Description)
    }
}

@Composable
private fun DocxView(paragraphs: List<String>) {
    LazyColumn(
        Modifier.fillMaxSize(),
        contentPadding = PaddingValues(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Text(stringResource(R.string.pdfeditor_docx_title), style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            InfoBanner(stringResource(R.string.pdfeditor_docx_note))
        }
        if (paragraphs.isEmpty()) {
            item { Text(stringResource(R.string.pdfeditor_docx_empty), color = Snapdeft.colors.ink2) }
        }
        items(paragraphs) { Text(it, style = MaterialTheme.typography.bodyLarge) }
    }
}

/** Renders a page bitmap for [ref] at [widthPx] (bucketed for caching). */
@Composable
private fun rememberPageBitmap(session: PdfSession, ref: PageRef, widthPx: Int): ImageBitmap? {
    val bucket = ((widthPx / 256) + 1) * 256
    val state = produceState<ImageBitmap?>(null, ref.source, ref.pageIndex, bucket) {
        value = session.render(ref, bucket)?.asImageBitmap()
    }
    return state.value
}

@Composable
private fun PageView(
    session: PdfSession,
    ref: PageRef,
    tool: EditTool,
    inkColor: Int,
    inkWidth: Float,
    selectedId: Long?,
    onSelect: (Long?) -> Unit,
    onText: (Pt) -> Unit,
    onPlaceSignature: (Pt) -> Unit,
) {
    val density = LocalDensity.current
    var scale by remember(ref.key) { mutableFloatStateOf(1f) }
    var offset by remember(ref.key) { mutableStateOf(Offset.Zero) }
    val live = remember { mutableStateListOf<Pt>() }
    var drag by remember { mutableStateOf<Pair<Long, Pt>?>(null) }
    val accent = Snapdeft.colors.accent

    BoxWithConstraints(Modifier.fillMaxSize().clipToBounds().padding(12.dp), contentAlignment = Alignment.Center) {
        val quarter = ref.rotation % 180 == 90
        val shownAspect = if (quarter) 1f / ref.aspect else ref.aspect
        val fitW = min(maxWidth.value, maxHeight.value * shownAspect)
        val fitH = fitW / shownAspect
        val boxW = (if (quarter) fitH else fitW).dp
        val boxH = (if (quarter) fitW else fitH).dp
        val bitmap = rememberPageBitmap(session, ref, with(density) { (boxW.toPx() * 1.6f).toInt() }.coerceAtMost(2048))

        Box(
            Modifier
                .graphicsLayer {
                    scaleX = scale
                    scaleY = scale
                    translationX = offset.x
                    translationY = offset.y
                }
                .then(
                    if (tool == EditTool.View) {
                        Modifier
                            .pointerInput(ref.key) {
                                detectTransformGestures { _, pan, zoom, _ ->
                                    scale = (scale * zoom).coerceIn(1f, 5f)
                                    offset = if (scale == 1f) Offset.Zero else offset + pan
                                }
                            }
                            .pointerInput(ref.key) {
                                detectTapGestures(onDoubleTap = {
                                    if (scale > 1f) { scale = 1f; offset = Offset.Zero } else scale = 2.5f
                                })
                            }
                    } else Modifier,
                ),
        ) {
            Box(
                Modifier
                    .size(boxW, boxH)
                    .graphicsLayer { rotationZ = ref.rotation.toFloat() }
                    .background(Color.White)
                    .border(BorderStroke(1.dp, Snapdeft.colors.line)),
            ) {
                bitmap?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.FillBounds) }
                Canvas(
                    Modifier
                        .fillMaxSize()
                        .pointerInput(tool, ref.key, inkColor, inkWidth) {
                            fun norm(o: Offset) = Pt((o.x / size.width).coerceIn(0f, 1f), (o.y / size.height).coerceIn(0f, 1f))
                            when (tool) {
                                EditTool.Pen, EditTool.Highlighter -> detectDragGestures(
                                    onDragStart = { live.clear(); live += norm(it) },
                                    onDragEnd = {
                                        val pts = live.toList()
                                        live.clear()
                                        if (pts.isNotEmpty()) {
                                            session.updateAnnotations(ref.key) {
                                                it + Annotation.Ink(PdfIds.next(), pts, inkColor, inkWidth, tool == EditTool.Highlighter)
                                            }
                                        }
                                    },
                                    onDragCancel = { live.clear() },
                                    onDrag = { change, _ -> live += norm(change.position) },
                                )
                                EditTool.Text -> detectTapGestures(onTap = { onText(norm(it)) })
                                EditTool.Signature -> detectTapGestures(onTap = { onPlaceSignature(norm(it)) })
                                EditTool.Select -> detectDragGestures(
                                    onDragStart = { o ->
                                        val p = norm(o)
                                        val hit = AnnotationGeometry.hit(ref.annotations, p.x, p.y, ref.aspect)
                                        onSelect(hit?.id)
                                        drag = hit?.let { it.id to Pt(0f, 0f) }
                                    },
                                    onDrag = { change, amount ->
                                        drag = drag?.let { (id, d) -> id to Pt(d.x + amount.x / size.width, d.y + amount.y / size.height) }
                                        change.consume()
                                    },
                                    onDragEnd = {
                                        drag?.let { (id, d) ->
                                            session.updateAnnotations(ref.key) { list ->
                                                list.map { if (it.id == id) AnnotationGeometry.moved(it, d.x, d.y) else it }
                                            }
                                        }
                                        drag = null
                                    },
                                    onDragCancel = { drag = null },
                                )
                                EditTool.View -> Unit
                            }
                        }
                        .pointerInput(tool, ref.key, "tap") {
                            if (tool == EditTool.Select) {
                                detectTapGestures(onTap = { o ->
                                    val hit = AnnotationGeometry.hit(ref.annotations, o.x / size.width, o.y / size.height, ref.aspect)
                                    onSelect(hit?.id)
                                })
                            }
                        },
                ) {
                    val shown = drag?.let { (id, d) ->
                        ref.annotations.map { if (it.id == id) AnnotationGeometry.moved(it, d.x, d.y) else it }
                    } ?: ref.annotations
                    drawIntoCanvas { canvas ->
                        OverlayPainter.draw(canvas.nativeCanvas, size.width, size.height, shown)
                        if (live.isNotEmpty()) {
                            OverlayPainter.drawInk(
                                canvas.nativeCanvas, size.width, size.height,
                                Annotation.Ink(0, live.toList(), inkColor, inkWidth, tool == EditTool.Highlighter),
                            )
                        }
                    }
                    val sel = shown.firstOrNull { it.id == selectedId }
                    if (sel != null) {
                        AnnotationGeometry.bounds(sel, ref.aspect)?.let { b ->
                            drawRect(
                                color = accent,
                                topLeft = Offset(b[0] * size.width, b[1] * size.height),
                                size = Size((b[2] - b[0]) * size.width, (b[3] - b[1]) * size.height),
                                style = Stroke(width = 2.dp.toPx()),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PageThumb(session: PdfSession, ref: PageRef, modifier: Modifier = Modifier) {
    val bitmap = rememberPageBitmap(session, ref, 240)
    Box(modifier.aspectRatio(1f), contentAlignment = Alignment.Center) {
        bitmap?.let {
            Image(
                it, null,
                Modifier.fillMaxSize().rotate(ref.rotation.toFloat()),
                contentScale = ContentScale.Fit,
            )
        }
    }
}

@Composable
private fun ThumbStrip(session: PdfSession, onPick: (Int) -> Unit) {
    val state = rememberLazyListState()
    LaunchedEffect(session.current) { if (session.pages.isNotEmpty()) state.animateScrollToItem(session.current) }
    LazyRow(
        state = state,
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        itemsIndexed(session.pages, key = { _, r -> r.key }) { i, ref ->
            val selected = i == session.current
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                PageThumb(
                    session, ref,
                    Modifier
                        .width(52.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .border(if (selected) 2.dp else 1.dp, if (selected) Snapdeft.colors.accent else Snapdeft.colors.line, RoundedCornerShape(6.dp))
                        .clickable { onPick(i) },
                )
                Text("${i + 1}", style = MaterialTheme.typography.labelSmall, color = Snapdeft.colors.ink2)
            }
        }
    }
}

@Composable
private fun PagesGrid(session: PdfSession, onOpenPage: (Int) -> Unit, onMerge: () -> Unit, onDeleteBlocked: () -> Unit) {
    LazyVerticalGrid(
        columns = GridCells.Adaptive(140.dp),
        contentPadding = PaddingValues(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxSize().navigationBarsPadding(),
    ) {
        item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(maxLineSpan) }) {
            OutlineButton(stringResource(R.string.pdfeditor_merge), onMerge, Modifier.fillMaxWidth(), icon = Icons.Rounded.Add)
        }
        itemsIndexed(session.pages, key = { _, r -> r.key }) { i, ref ->
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, if (i == session.current) Snapdeft.colors.accent else Snapdeft.colors.line),
            ) {
                Column(Modifier.padding(8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    PageThumb(session, ref, Modifier.fillMaxWidth().clickable { onOpenPage(i) })
                    Text(stringResource(R.string.pdfeditor_page_of, i + 1, session.pages.size), style = MaterialTheme.typography.labelSmall, color = Snapdeft.colors.ink2)
                    Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                        IconButton(onClick = { session.move(i, i - 1) }, enabled = i > 0, modifier = Modifier.size(36.dp)) {
                            Icon(Icons.AutoMirrored.Rounded.ArrowBack, stringResource(R.string.pdfeditor_move_left), Modifier.size(20.dp))
                        }
                        IconButton(onClick = { session.rotate(ref.key) }, modifier = Modifier.size(36.dp)) {
                            Icon(Icons.Rounded.RotateRight, stringResource(R.string.pdfeditor_rotate), Modifier.size(20.dp))
                        }
                        IconButton(onClick = { if (!session.delete(ref.key)) onDeleteBlocked() }, modifier = Modifier.size(36.dp)) {
                            Icon(Icons.Rounded.Delete, stringResource(R.string.pdfeditor_delete_page), Modifier.size(20.dp), tint = Snapdeft.colors.danger)
                        }
                        IconButton(onClick = { session.move(i, i + 1) }, enabled = i < session.pages.lastIndex, modifier = Modifier.size(36.dp)) {
                            Icon(Icons.AutoMirrored.Rounded.ArrowForward, stringResource(R.string.pdfeditor_move_right), Modifier.size(20.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SmallRoundButton(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, enabled: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surface.copy(alpha = if (enabled) 0.95f else 0.5f),
        border = BorderStroke(1.dp, Snapdeft.colors.line),
        modifier = Modifier.size(40.dp),
    ) {
        Box(contentAlignment = Alignment.Center) { Icon(icon, label, Modifier.size(20.dp)) }
    }
}

@Composable
private fun ToolOptions(
    tool: EditTool,
    penColor: Int,
    colors: List<Int>,
    onColor: (Int) -> Unit,
    width: Float,
    onWidth: (Float) -> Unit,
    selected: Annotation?,
    onDelete: () -> Unit,
    onResize: (Float) -> Unit,
    onEditText: () -> Unit,
) {
    when {
        tool == EditTool.Pen || tool == EditTool.Highlighter -> Row(
            Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            colors.forEach { c ->
                Box(
                    Modifier
                        .size(28.dp)
                        .clip(CircleShape)
                        .background(Color(c))
                        .border(if (c == penColor) 3.dp else 1.dp, if (c == penColor) MaterialTheme.colorScheme.onSurface else Snapdeft.colors.line, CircleShape)
                        .clickable { onColor(c) },
                )
            }
            Slider(width, onWidth, valueRange = 0.002f..0.016f, modifier = Modifier.weight(1f))
        }
        tool == EditTool.Select && selected != null && selected !is Annotation.Ink -> Row(
            Modifier.fillMaxWidth().padding(horizontal = 12.dp),
            horizontalArrangement = Arrangement.Center,
        ) {
            if (selected is Annotation.Text) {
                TextButton(onClick = onEditText) {
                    Icon(Icons.Rounded.Edit, null, Modifier.size(18.dp)); Spacer(Modifier.width(4.dp)); Text(stringResource(R.string.pdfeditor_text_edit))
                }
            }
            IconButton(onClick = { onResize(1f / 1.15f) }) { Icon(Icons.Rounded.Remove, stringResource(R.string.pdfeditor_smaller)) }
            IconButton(onClick = { onResize(1.15f) }) { Icon(Icons.Rounded.Add, stringResource(R.string.pdfeditor_bigger)) }
            IconButton(onClick = onDelete) { Icon(Icons.Rounded.Delete, stringResource(R.string.pdfeditor_delete_item), tint = Snapdeft.colors.danger) }
        }
        else -> Unit
    }
}

@Composable
private fun ToolBar(tool: EditTool, canUndo: Boolean, onTool: (EditTool) -> Unit, onSignatures: () -> Unit, onUndo: () -> Unit) {
    val items = listOf(
        Triple(EditTool.View, Icons.Rounded.PanTool, R.string.pdfeditor_tool_view),
        Triple(EditTool.Pen, Icons.Rounded.Draw, R.string.pdfeditor_tool_pen),
        Triple(EditTool.Highlighter, Icons.Rounded.Highlight, R.string.pdfeditor_tool_highlighter),
        Triple(EditTool.Text, Icons.Rounded.TextFields, R.string.pdfeditor_tool_text),
        Triple(EditTool.Signature, Icons.Rounded.Edit, R.string.pdfeditor_tool_signature),
        Triple(EditTool.Select, Icons.Rounded.OpenWith, R.string.pdfeditor_tool_select),
    )
    Row(
        Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 4.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceEvenly,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        items.forEach { (t, icon, label) ->
            val on = t == tool
            Column(
                Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (on) Snapdeft.colors.accent.copy(alpha = 0.12f) else Color.Transparent)
                    .clickable { if (t == EditTool.Signature && on) onSignatures() else onTool(t) }
                    .padding(horizontal = 6.dp, vertical = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Icon(icon, null, tint = if (on) Snapdeft.colors.accent else MaterialTheme.colorScheme.onSurface, modifier = Modifier.size(22.dp))
                Text(stringResource(label), style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        IconButton(onClick = onUndo, enabled = canUndo) { Icon(Icons.AutoMirrored.Rounded.Undo, stringResource(R.string.pdfeditor_undo)) }
    }
}

@Composable
private fun TextDialog(initial: Annotation.Text?, onDismiss: () -> Unit, onDone: (String, Float, Int) -> Unit) {
    var text by remember { mutableStateOf(initial?.text.orEmpty()) }
    var size by remember { mutableFloatStateOf(initial?.size ?: 0.032f) }
    var color by remember { mutableStateOf(initial?.color ?: PenColors[0]) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(if (initial == null) R.string.pdfeditor_text_title else R.string.pdfeditor_text_edit)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(text, { text = it }, placeholder = { Text(stringResource(R.string.pdfeditor_text_hint)) }, modifier = Modifier.fillMaxWidth(), minLines = 2)
                Text(stringResource(R.string.pdfeditor_text_size), style = MaterialTheme.typography.labelMedium)
                Slider(size, { size = it }, valueRange = 0.015f..0.09f)
                Text(stringResource(R.string.pdfeditor_colour), style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PenColors.forEach { c ->
                        Box(
                            Modifier.size(30.dp).clip(CircleShape).background(Color(c))
                                .border(if (c == color) 3.dp else 1.dp, if (c == color) MaterialTheme.colorScheme.onSurface else Snapdeft.colors.line, CircleShape)
                                .clickable { color = c },
                        )
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { onDone(text, size, color) }, enabled = text.isNotBlank()) { Text(stringResource(R.string.pdfeditor_done)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.action_cancel)) } },
    )
}

@Composable
private fun SignatureSheet(context: Context, onDismiss: () -> Unit, onChoose: (File) -> Unit, onDeleted: (File) -> Unit) {
    var files by remember { mutableStateOf(SignatureStore.list(context)) }
    var drawing by remember { mutableStateOf(files.isEmpty()) }
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp).navigationBarsPadding().padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.pdfeditor_signatures), style = MaterialTheme.typography.titleMedium)
            Text(stringResource(R.string.pdfeditor_signatures_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            if (files.isNotEmpty()) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(files, key = { it.path }) { f ->
                        val bmp = remember(f.path) { BitmapFactory.decodeFile(f.path)?.asImageBitmap() }
                        Surface(
                            onClick = { onChoose(f) },
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, Snapdeft.colors.line),
                        ) {
                            Box(Modifier.size(160.dp, 80.dp).padding(8.dp)) {
                                bmp?.let { Image(it, null, Modifier.fillMaxSize(), contentScale = ContentScale.Fit) }
                                IconButton(
                                    onClick = { f.delete(); onDeleted(f); files = SignatureStore.list(context) },
                                    modifier = Modifier.align(Alignment.TopEnd).size(28.dp),
                                ) {
                                    Icon(Icons.Rounded.Delete, stringResource(R.string.pdfeditor_signature_delete), Modifier.size(16.dp), tint = Color(0xFF57524B))
                                }
                            }
                        }
                    }
                }
            }
            if (drawing) {
                SignaturePad(context, onSaved = { f -> files = SignatureStore.list(context); drawing = false; onChoose(f) })
            } else {
                OutlineButton(stringResource(R.string.pdfeditor_signature_new), { drawing = true }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Draw)
            }
        }
    }
}

@Composable
private fun SignaturePad(context: Context, onSaved: (File) -> Unit) {
    val scope = rememberCoroutineScope()
    val strokes = remember { mutableStateListOf<List<Pt>>() }
    val live = remember { mutableStateListOf<Pt>() }
    var padSize by remember { mutableStateOf(Size(1f, 1f)) }
    val ink = 0xFF1C1A17.toInt()
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.pdfeditor_signature_pad), style = MaterialTheme.typography.labelMedium, color = Snapdeft.colors.ink2)
        Canvas(
            Modifier
                .fillMaxWidth()
                .aspectRatio(2.6f)
                .clip(RoundedCornerShape(16.dp))
                .background(Color.White)
                .border(1.dp, Snapdeft.colors.line, RoundedCornerShape(16.dp))
                .pointerInput(Unit) {
                    fun norm(o: Offset) = Pt((o.x / size.width).coerceIn(0f, 1f), (o.y / size.height).coerceIn(0f, 1f))
                    detectDragGestures(
                        onDragStart = { live.clear(); live += norm(it) },
                        onDrag = { c, _ -> live += norm(c.position) },
                        onDragEnd = { strokes += live.toList(); live.clear() },
                        onDragCancel = { live.clear() },
                    )
                },
        ) {
            padSize = size
            drawIntoCanvas { c ->
                (strokes + listOf(live.toList())).forEach { s ->
                    OverlayPainter.drawInk(c.nativeCanvas, size.width, size.height, Annotation.Ink(0, s, Color(ink).toArgb(), 0.012f))
                }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlineButton(stringResource(R.string.pdfeditor_signature_clear), { strokes.clear(); live.clear() }, Modifier.weight(1f))
            GradientButton(
                stringResource(R.string.pdfeditor_signature_use),
                {
                    scope.launch {
                        SignatureStore.save(context, strokes.toList(), padSize.width, padSize.height, ink)?.let(onSaved)
                    }
                },
                Modifier.weight(1f),
                enabled = strokes.isNotEmpty(),
                height = 48.dp,
            )
        }
    }
}

