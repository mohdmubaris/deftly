package com.snapdeft.features.scanner

import android.app.Activity
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DocumentScanner
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.automirrored.rounded.TextSnippet
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.BusyOverlay
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.SecondaryButton
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.tools.ToolActions
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.ui.AiFeature
import com.snapdeft.core.ui.MediaKind
import com.snapdeft.core.ui.SaveItem
import com.snapdeft.core.ui.findActivity
import com.snapdeft.core.ui.rememberAiGate
import com.snapdeft.core.ui.rememberDocumentPicker
import com.snapdeft.core.ui.rememberFileSaver
import com.snapdeft.core.ui.rememberMediaPicker
import com.snapdeft.core.ui.userMessage
import coil3.compose.AsyncImage
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

/** Internal navigation inside the Scan & PDF tool. */
private sealed interface ScanRoute {
    data object Home : ScanRoute
    data class Result(val pages: List<Uri>, val pdf: File) : ScanRoute
    data class Tools(val pdf: File, val name: String) : ScanRoute
    data class Chat(val pdf: File, val name: String) : ScanRoute
    data class TextResult(val text: String, val title: String) : ScanRoute
}

/**
 * Entry point for the "scanner" tool: ML Kit document scanner → PDF/JPEG, on-device OCR,
 * PDF tools (merge, compress, reorder, rotate, delete, sign), ✦ chat with a PDF, ✦ enhanced OCR
 * and ✦ form auto-fill. [action]: SCAN, IMPORT, IMAGES_TO_PDF, `pdf:<uri>`, `chat:<uri>`.
 */
@Composable
fun ScannerScreen(action: String?, onBack: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val haptics = LocalHaptics.current
    var stack by remember { mutableStateOf(listOf<ScanRoute>(ScanRoute.Home)) }
    var busy by remember { mutableStateOf<String?>(null) }
    val route = stack.last()
    fun push(r: ScanRoute) { stack = stack + r }
    fun replace(r: ScanRoute) { stack = stack.dropLast(1) + r }
    fun pop() { if (stack.size > 1) stack = stack.dropLast(1) else onBack() }
    BackHandler(enabled = stack.size > 1) { pop() }

    val msgPreparing = stringResource(R.string.scanner_preparing)
    val msgNoScanner = stringResource(R.string.scanner_unavailable)

    fun fail(t: Throwable) {
        if (t is CancellationException) throw t
        busy = null
        haptics.error()
        scope.launch { snackbar.showSnackbar(t.userMessage(context)) }
    }

    fun openPdfs(uris: List<Uri>, chat: Boolean = false) {
        busy = msgPreparing
        scope.launch {
            runCatching {
                val files = uris.map { AppGraph.files.importToWork(it, "pdf") }
                val file = if (files.size == 1) files.first() else PdfOps.merge(context, files, AppGraph.files.newWorkFile("merged", "pdf"))
                val name = (if (uris.size == 1) AppGraph.files.displayName(uris.first()) else null) ?: AppGraph.files.suggestedName("Snapdeft PDF", "pdf")
                busy = null
                push(if (chat) ScanRoute.Chat(file, name) else ScanRoute.Tools(file, name))
            }.onFailure(::fail)
        }
    }

    fun imagesToPdf(uris: List<Uri>) {
        busy = msgPreparing
        scope.launch {
            runCatching {
                val out = PdfOps.imagesToPdf(context, uris, AppGraph.files.newWorkFile("images", "pdf"))
                busy = null
                haptics.success()
                push(ScanRoute.Result(uris, out))
            }.onFailure(::fail)
        }
    }

    // ML Kit document scanner (Google Play services UI: edge detection, crop, filters).
    val scanLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { res ->
        if (res.resultCode != Activity.RESULT_OK) return@rememberLauncherForActivityResult
        val result = GmsDocumentScanningResult.fromActivityResultIntent(res.data) ?: return@rememberLauncherForActivityResult
        val pages = result.pages?.map { it.imageUri }.orEmpty()
        busy = msgPreparing
        scope.launch {
            runCatching {
                val pdfUri = result.pdf?.uri
                val pdf = if (pdfUri != null) AppGraph.files.importToWork(pdfUri, "pdf")
                else PdfOps.imagesToPdf(context, pages, AppGraph.files.newWorkFile("scan", "pdf"))
                busy = null
                haptics.success()
                push(ScanRoute.Result(pages, pdf))
            }.onFailure(::fail)
        }
    }
    fun startScan() {
        val activity = context.findActivity() ?: return
        val options = GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(true)
            .setPageLimit(50)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG, GmsDocumentScannerOptions.RESULT_FORMAT_PDF)
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .build()
        GmsDocumentScanning.getClient(options).getStartScanIntent(activity)
            .addOnSuccessListener { sender -> scanLauncher.launch(IntentSenderRequest.Builder(sender).build()) }
            .addOnFailureListener { scope.launch { snackbar.showSnackbar(msgNoScanner) } }
    }

    val imagePicker = rememberMediaPicker(MediaKind.Images, multiple = true) { imagesToPdf(it) }
    val pdfPicker = rememberDocumentPicker(arrayOf("application/pdf"), multiple = true) { openPdfs(it) }

    // Deep links, shortcuts, widgets, share target and Library hand-offs.
    LaunchedEffect(action) {
        val name = ToolActions.name(action)
        val arg = ToolActions.argument(action)
        when (name) {
            ToolActions.SCAN -> startScan()
            ToolActions.PDF -> arg?.let { openPdfs(listOf(Uri.parse(it))) }
            ToolActions.CHAT -> {
                val handed = AppGraph.inbox.takeFiles(ToolId.Scanner)
                val uris = handed.ifEmpty { listOfNotNull(arg?.let(Uri::parse)) }
                if (uris.isNotEmpty()) openPdfs(uris, chat = true)
            }
            ToolActions.IMPORT, ToolActions.IMAGES_TO_PDF -> {
                val uris = AppGraph.inbox.takeFiles(ToolId.Scanner)
                if (uris.isEmpty()) return@LaunchedEffect
                val allPdf = uris.all { (AppGraph.files.mimeOf(it) ?: "") == "application/pdf" }
                if (allPdf) openPdfs(uris) else imagesToPdf(uris.filter { (AppGraph.files.mimeOf(it) ?: "image/").startsWith("image/") })
            }
        }
    }

    when (val r = route) {
        ScanRoute.Home -> ScanHome(
            onBack = onBack,
            onScan = ::startScan,
            onImages = { imagePicker.pick() },
            onPdf = { pdfPicker.pick() },
        )
        is ScanRoute.Result -> ScanResultScreen(
            route = r,
            onBack = ::pop,
            onTools = { name -> push(ScanRoute.Tools(r.pdf, name)) },
            onChat = { name -> push(ScanRoute.Chat(r.pdf, name)) },
            onText = { text, title -> push(ScanRoute.TextResult(text, title)) },
        )
        is ScanRoute.Tools -> PdfToolsScreen(
            file = r.pdf,
            name = r.name,
            onBack = ::pop,
            onReplace = { file -> replace(ScanRoute.Tools(file, r.name)) },
            onChat = { push(ScanRoute.Chat(r.pdf, r.name)) },
            onText = { text -> push(ScanRoute.TextResult(text, r.name)) },
        )
        is ScanRoute.Chat -> PdfChatScreen(file = r.pdf, name = r.name, onBack = ::pop)
        is ScanRoute.TextResult -> TextResultScreen(text = r.text, title = r.title, onBack = ::pop)
    }
    busy?.let { BusyOverlay(it) }
}

@Composable
private fun ScanHome(onBack: () -> Unit, onScan: () -> Unit, onImages: () -> Unit, onPdf: () -> Unit) {
    ToolScaffold(title = stringResource(R.string.tool_scanner), onBack = onBack) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            SnapdeftCard(Modifier.fillMaxWidth()) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    ToolTile(Icons.Rounded.DocumentScanner, ScannerColor)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(stringResource(R.string.scanner_hero_title), style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.SemiBold))
                        Text(stringResource(R.string.scanner_hero_body), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
                    }
                }
                Spacer(Modifier.height(14.dp))
                GradientButton(stringResource(R.string.scanner_scan), onScan, Modifier.fillMaxWidth(), icon = Icons.Rounded.DocumentScanner, height = 48.dp)
            }
            HomeAction(Icons.Rounded.AddPhotoAlternate, stringResource(R.string.scanner_images_to_pdf), stringResource(R.string.scanner_images_to_pdf_desc), onImages)
            HomeAction(Icons.Rounded.PictureAsPdf, stringResource(R.string.scanner_open_pdf), stringResource(R.string.scanner_open_pdf_desc), onPdf)
            SnapdeftCard(Modifier.fillMaxWidth()) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AiBadge()
                    Text(stringResource(R.string.scanner_ai_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun HomeAction(icon: ImageVector, title: String, subtitle: String, onClick: () -> Unit) {
    SnapdeftCard(Modifier.fillMaxWidth(), onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            ToolTile(icon, ScannerColor, size = 40.dp)
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            }
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = Snapdeft.colors.ink2)
        }
    }
}

@Composable
private fun ScanResultScreen(
    route: ScanRoute.Result,
    onBack: () -> Unit,
    onTools: (String) -> Unit,
    onChat: (String) -> Unit,
    onText: (String, String) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = LocalSnackbarHostState.current
    val nav = LocalAppNavigator.current
    val saver = rememberFileSaver(ToolId.Scanner)
    val ai = rememberAiGate()
    val name = remember { AppGraph.files.suggestedName("Snapdeft Scan", "pdf") }
    var busy by remember { mutableStateOf<String?>(null) }
    val pageCount by produceState(route.pages.size, route.pdf) { value = withContext(Dispatchers.IO) { PdfThumbs.pageCount(route.pdf) } }
    val msgReading = stringResource(R.string.scanner_reading_text)
    val msgNoText = stringResource(R.string.scanner_no_text)

    fun ocr(enhanced: Boolean) {
        busy = msgReading
        scope.launch {
            runCatching {
                val texts = if (route.pages.isNotEmpty()) {
                    route.pages.map { if (enhanced) Ocr.enhanced(context, it) else Ocr.onDevice(context, it) }
                } else {
                    val count = PdfThumbs.pageCount(route.pdf)
                    (0 until count).map { i ->
                        val bmp = withContext(Dispatchers.IO) { PdfThumbs.render(route.pdf, i, 1800) } ?: return@map ""
                        if (enhanced) Ocr.enhanced(bmp) else Ocr.onDevice(bmp)
                    }
                }
                busy = null
                val text = PageMarkers.join(texts)
                if (texts.all { it.isBlank() }) snackbar.showSnackbar(msgNoText) else onText(text, name.substringBeforeLast('.'))
            }.onFailure {
                busy = null
                if (enhanced) snackbar.showAiFailure(it, context, nav) else snackbar.showSnackbar(it.userMessage(context))
            }
        }
    }

    ToolScaffold(title = stringResource(R.string.scanner_result_title), onBack = onBack) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                pluralStringResource(R.plurals.scanner_pages, pageCount, pageCount),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
            LazyRow(contentPadding = PaddingValues(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (route.pages.isNotEmpty()) {
                    itemsIndexed(route.pages) { _, uri ->
                        AsyncImage(
                            model = uri,
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.width(140.dp).aspectRatio(0.72f).clip(RoundedCornerShape(16.dp)).background(Color.White),
                        )
                    }
                } else {
                    itemsIndexed(List(pageCount) { it }) { _, i -> PdfPageThumb(route.pdf, i, Modifier.width(140.dp)) }
                }
            }
            Column(Modifier.padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                GradientButton(stringResource(R.string.scanner_save_pdf), {
                    saver.save(SaveItem(route.pdf, name, "application/pdf"))
                }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Save)
                if (route.pages.isNotEmpty()) {
                    SecondaryButton(stringResource(R.string.scanner_save_images), {
                        scope.launch {
                            val items = route.pages.mapIndexed { i, uri ->
                                val f = AppGraph.files.importToWork(uri, "jpg")
                                SaveItem(f, "${name.substringBeforeLast('.')} (${i + 1}).jpg", "image/jpeg")
                            }
                            saver.saveAll(items)
                        }
                    }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Image)
                }
                SecondaryButton(stringResource(R.string.action_share), {
                    saver.share(listOf(SaveItem(route.pdf, name, "application/pdf")))
                }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Share)
                SecondaryButton(stringResource(R.string.scanner_pdf_tools), { onTools(name) }, Modifier.fillMaxWidth(), icon = Icons.Rounded.PictureAsPdf)
                SecondaryButton(stringResource(R.string.scanner_extract_text), { ocr(enhanced = false) }, Modifier.fillMaxWidth(), icon = Icons.AutoMirrored.Rounded.TextSnippet)
                AiAction(stringResource(R.string.scanner_enhanced_ocr), stringResource(R.string.scanner_enhanced_ocr_desc)) {
                    ai.run(AiFeature.EnhancedOcr) { ocr(enhanced = true) }
                }
                AiAction(stringResource(R.string.scanner_chat), stringResource(R.string.scanner_chat_desc)) {
                    ai.run(AiFeature.PdfChat) { onChat(name) }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
    busy?.let { BusyOverlay(it) }
}

/** Design v3 tool colours (flat solid tile, white icon). */
internal val ScannerColor = Color(0xFFC8283A)

/** Flat rounded tile with a white Material Rounded icon (design v3: no gradients). */
@Composable
internal fun ToolTile(icon: ImageVector, color: Color, size: androidx.compose.ui.unit.Dp = 48.dp) {
    Box(Modifier.size(size).clip(RoundedCornerShape(10.dp)).background(color), contentAlignment = Alignment.Center) {
        Icon(icon, null, tint = Color.White, modifier = Modifier.size(size * 0.5f))
    }
}

/** A tappable row for an AI feature, always marked with the ✦ AI badge. */
@Composable
internal fun AiAction(title: String, subtitle: String, onClick: () -> Unit) {
    SnapdeftCard(Modifier.fillMaxWidth(), onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(title, style = MaterialTheme.typography.titleMedium)
                    AiBadge()
                }
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            }
            Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, tint = Snapdeft.colors.ink2)
        }
    }
}

/** One rendered PDF page (platform PdfRenderer), white card. [revision] forces a re-render. */
@Composable
internal fun PdfPageThumb(file: File, index: Int, modifier: Modifier = Modifier, revision: Int = 0) {
    val bmp by produceState<android.graphics.Bitmap?>(null, file, index, revision) {
        value = withContext(Dispatchers.IO) { PdfThumbs.render(file, index, 360) }
    }
    Box(modifier.aspectRatio(0.72f).clip(RoundedCornerShape(16.dp)).background(Color.White), contentAlignment = Alignment.Center) {
        bmp?.let { Image(it.asImageBitmap(), null, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxSize()) }
    }
}

/** Extracted / OCR text with copy, share and save as .txt. */
@Composable
private fun TextResultScreen(text: String, title: String, onBack: () -> Unit) {
    val clipboard = LocalClipboardManager.current
    val snackbar = LocalSnackbarHostState.current
    val scope = rememberCoroutineScope()
    val saver = rememberFileSaver(ToolId.Scanner)
    val copied = stringResource(R.string.action_copied)
    fun txtItem(): SaveItem {
        val f = AppGraph.files.newWorkFile("text", "txt").apply { writeText(text) }
        return SaveItem(f, "$title.txt", "text/plain")
    }
    ToolScaffold(
        title = stringResource(R.string.scanner_text_title),
        onBack = onBack,
        actions = {
            IconButton(onClick = { clipboard.setText(AnnotatedString(text)); scope.launch { snackbar.showSnackbar(copied) } }) {
                Icon(Icons.Rounded.ContentCopy, stringResource(R.string.action_copy))
            }
            IconButton(onClick = { saver.share(listOf(txtItem())) }) { Icon(Icons.Rounded.Share, stringResource(R.string.action_share)) }
            IconButton(onClick = { saver.save(txtItem()) }) { Icon(Icons.Rounded.Save, stringResource(R.string.action_save)) }
        },
    ) { p ->
        Column(Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).padding(20.dp).navigationBarsPadding()) {
            InfoBanner(stringResource(R.string.scanner_text_note))
            Spacer(Modifier.height(12.dp))
            SelectionContainer { Text(text, style = MaterialTheme.typography.bodyLarge) }
        }
    }
}
