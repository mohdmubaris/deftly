package com.snapdeft.features.converter

import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.RotateRight
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Flip
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Transform
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.designsystem.CardShape
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.OutlineButton
import com.snapdeft.core.designsystem.SizeComparison
import com.snapdeft.core.designsystem.SkeletonBox
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.haptics.LocalHaptics
import com.snapdeft.core.tools.ToolId
import com.snapdeft.core.ui.MediaKind
import com.snapdeft.core.ui.SaveItem
import com.snapdeft.core.ui.rememberDocumentPicker
import com.snapdeft.core.ui.rememberFileSaver
import com.snapdeft.core.ui.rememberMediaPicker
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class ConvState { Waiting, Working, Done, Failed }

class ConvItem(val id: Long, val uri: Uri, val name: String, val mime: String?, val bytes: Long) {
    var state by mutableStateOf(ConvState.Waiting)
}

class ConverterViewModel : ViewModel() {
    val items = mutableStateListOf<ConvItem>()
    val results = mutableStateListOf<SaveItem>()
    var options by mutableStateOf(ConvertOptions())
        private set
    var selectedId by mutableStateOf<Long?>(null)
    var running by mutableStateOf(false)
        private set
    var overLimit by mutableStateOf(false)
    private var nextId = 1L
    private var job: Job? = null

    val selected get() = items.firstOrNull { it.id == selectedId } ?: items.firstOrNull()
    val doneCount get() = items.count { it.state == ConvState.Done || it.state == ConvState.Failed }

    fun add(uris: List<Uri>) {
        viewModelScope.launch {
            val room = MAX_ITEMS - items.size
            overLimit = uris.size > room
            val files = AppGraph.files
            val added = withContext(Dispatchers.IO) {
                uris.take(room.coerceAtLeast(0)).map { u ->
                    ConvItem(nextId++, u, files.displayName(u)?.substringBeforeLast('.')?.replace(Regex("[^\\p{L}\\p{N} ._-]"), "_")?.take(60) ?: "image", files.mimeOf(u), files.sizeOf(u))
                }
            }
            items += added
            reset()
        }
    }

    fun remove(item: ConvItem) { items.remove(item); reset() }
    fun clear() { items.clear(); reset() }

    fun update(transform: (ConvertOptions) -> ConvertOptions) {
        if (running) return
        options = transform(options)
        reset()
    }

    /** Results no longer match the settings: forget them. */
    private fun reset() {
        if (running) return
        results.forEach { it.file.delete() }
        results.clear()
        items.forEach { it.state = ConvState.Waiting }
    }

    fun cancel() { job?.cancel() }

    fun run() {
        if (running || items.isEmpty()) return
        reset()
        val o = options
        running = true
        job = viewModelScope.launch {
            val merged = if (o.format == OutFormat.Pdf && o.onePdf && items.size > 1) AppGraph.files.newWorkFile("converted", "pdf") else null
            val pdf = merged?.let { ConverterEngine.PdfWriter(it) }
            var pdfPages = 0
            try {
                for (item in items.toList()) {
                    item.state = ConvState.Working
                    try {
                        ConverterEngine.forEachSource(AppGraph.app, item.uri, item.mime) { source, page ->
                            withContext(Dispatchers.Default) {
                                val edited = ConverterEngine.edit(source, o)
                                source.recycle()
                                if (pdf != null) {
                                    pdf.add(edited); pdfPages++
                                } else {
                                    val file = AppGraph.files.newWorkFile("conv", o.format.ext)
                                    ConverterEngine.write(edited, o, file)
                                    val suffix = if (item.mime == "application/pdf" && o.format != OutFormat.Pdf || page > 0) "-${page + 1}" else ""
                                    withContext(Dispatchers.Main) { results += SaveItem(file, "${item.name}$suffix.${o.format.ext}", o.format.mime) }
                                }
                                edited.recycle()
                            }
                        }
                        item.state = ConvState.Done
                    } catch (e: CancellationException) {
                        item.state = ConvState.Waiting
                        throw e
                    } catch (_: Throwable) {
                        item.state = ConvState.Failed
                    }
                }
            } finally {
                withContext(kotlinx.coroutines.NonCancellable + Dispatchers.IO) { runCatching { pdf?.close() } }
                if (merged != null && pdfPages > 0 && merged.exists()) {
                    results += SaveItem(merged, AppGraph.files.suggestedName("Snapdeft images", "pdf"), "application/pdf")
                }
                running = false
            }
        }
    }

    override fun onCleared() {
        results.forEach { it.file.delete() }
    }

    companion object { const val MAX_ITEMS = 30 }
}

/** Image converter: up to 30 photos or PDFs, edits, size presets; all on the device. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ConverterScreen(action: String?, onBack: () -> Unit) {
    val vm: ConverterViewModel = viewModel()
    val saver = rememberFileSaver(ToolId.Converter)
    val haptics = LocalHaptics.current
    val snackbar = LocalSnackbarHostState.current
    val scope = rememberCoroutineScope()
    val limit = stringResource(R.string.converter_limit)
    val photos = rememberMediaPicker(MediaKind.Images, multiple = true) { vm.add(it) }
    val pdfs = rememberDocumentPicker(arrayOf("application/pdf", "image/*"), multiple = true) { vm.add(it) }

    LaunchedEffect(Unit) {
        AppGraph.inbox.takeFiles(ToolId.Converter).takeIf { it.isNotEmpty() }?.let(vm::add)
    }
    LaunchedEffect(vm.overLimit) {
        if (vm.overLimit) { snackbar.showSnackbar(limit); vm.overLimit = false }
    }
    LaunchedEffect(vm.running) { if (!vm.running && vm.results.isNotEmpty()) haptics.success() }

    ToolScaffold(
        title = stringResource(R.string.tool_converter),
        onBack = onBack,
        actions = {
            if (vm.items.isNotEmpty()) {
                IconButton(onClick = { photos.pick() }, enabled = !vm.running) { Icon(Icons.Rounded.AddPhotoAlternate, stringResource(R.string.converter_add)) }
                TextButton(onClick = { vm.clear() }, enabled = !vm.running) { Text(stringResource(R.string.action_clear)) }
            }
        },
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (vm.items.isEmpty()) {
                EmptyState(Icons.Rounded.Transform, stringResource(R.string.converter_empty_title), stringResource(R.string.converter_empty_body))
                GradientButton(stringResource(R.string.action_pick_photos), { photos.pick() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.AddPhotoAlternate)
                OutlineButton(stringResource(R.string.converter_pick_pdf), { pdfs.pick() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.PictureAsPdf)
                return@Column
            }
            Preview(vm)
            FileStrip(vm)
            Options(vm)

            if (vm.running) {
                LinearProgressIndicator({ vm.doneCount / vm.items.size.toFloat() }, Modifier.fillMaxWidth())
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.converter_progress, vm.doneCount, vm.items.size), Modifier.weight(1f), color = Snapdeft.colors.ink2)
                    TextButton(onClick = { vm.cancel() }) { Text(stringResource(R.string.action_cancel)) }
                }
            } else if (vm.results.isEmpty()) {
                if (vm.items.all { it.state == ConvState.Failed }) InfoBanner(stringResource(R.string.error_cant_read_file), tone = com.snapdeft.core.designsystem.BannerTone.Error)
                GradientButton(stringResource(R.string.converter_run, vm.options.format.label), { vm.run() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Transform)
            } else {
                val failed = vm.items.count { it.state == ConvState.Failed }
                if (failed > 0) InfoBanner(stringResource(R.string.converter_failed, failed), tone = com.snapdeft.core.designsystem.BannerTone.Error)
                SizeComparison(vm.items.filter { it.state == ConvState.Done }.sumOf { it.bytes }, vm.results.sumOf { it.file.length() })
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    GradientButton(
                        stringResource(if (vm.results.size > 1) R.string.converter_save_all else R.string.action_save),
                        { scope.launch { saver.saveAll(withContext(Dispatchers.IO) { vm.results.toList().map(::copyForSave) }) } }, Modifier.weight(1f), height = 48.dp,
                    )
                    OutlineButton(stringResource(R.string.action_share), { saver.share(vm.results.toList()) }, Modifier.weight(1f), icon = Icons.Rounded.Share)
                }
            }
            Text(stringResource(R.string.converter_privacy), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
        }
    }
}

/** "Keep in Snapdeft" moves the file; saving a copy lets the person save or share again. */
private fun copyForSave(item: SaveItem): SaveItem {
    val copy = AppGraph.files.newWorkFile("save", item.file.extension)
    item.file.copyTo(copy, overwrite = true)
    return item.copy(file = copy)
}

@Composable
private fun Preview(vm: ConverterViewModel) {
    val context = LocalContext.current
    val item = vm.selected
    val o = vm.options
    var source by remember { mutableStateOf<Pair<Long, Bitmap>?>(null) }
    val shown by produceState<Bitmap?>(null, item?.id, o.copy(quality = 0)) {
        val current = item ?: return@produceState
        delay(80)
        value = withContext(Dispatchers.Default) {
            runCatching {
                val base = source?.takeIf { it.first == current.id }?.second ?: run {
                    var first: Bitmap? = null
                    ConverterEngine.forEachSource(context, current.uri, current.mime, 900, firstOnly = true) { b, _ -> first = b }
                    first!!.also { source = current.id to it }
                }
                ConverterEngine.edit(base, o)
            }.getOrNull()
        }
    }
    Box(Modifier.fillMaxWidth().height(280.dp).clip(CardShape).border(1.dp, Snapdeft.colors.line, CardShape), contentAlignment = Alignment.Center) {
        val bmp = shown
        if (bmp == null) SkeletonBox(Modifier.fillMaxSize()) else Image(bmp.asImageBitmap(), item?.name, Modifier.fillMaxSize().padding(8.dp), contentScale = ContentScale.Fit)
    }
}

@Composable
private fun FileStrip(vm: ConverterViewModel) {
    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(vm.items, key = { it.id }) { item ->
            val on = vm.selected?.id == item.id
            Row(
                Modifier.clip(RoundedCornerShape(10.dp)).border(1.dp, if (on) Snapdeft.colors.accent else Snapdeft.colors.line, RoundedCornerShape(10.dp))
                    .clickable { vm.selectedId = item.id }.padding(start = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                when (item.state) {
                    ConvState.Done -> Icon(Icons.Rounded.CheckCircle, stringResource(R.string.action_done), Modifier.size(18.dp), tint = Snapdeft.colors.success)
                    ConvState.Failed -> Icon(Icons.Rounded.ErrorOutline, stringResource(R.string.error_cant_read_file), Modifier.size(18.dp), tint = Snapdeft.colors.danger)
                    else -> Unit
                }
                Text(item.name.take(18), style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 6.dp))
                IconButton(onClick = { vm.remove(item) }, enabled = !vm.running) { Icon(Icons.Rounded.Close, stringResource(R.string.converter_remove, item.name), Modifier.size(16.dp)) }
            }
        }
    }
}

private val SizePreset.label: Int
    get() = when (this) {
        SizePreset.Original -> R.string.converter_size_original
        SizePreset.Web -> R.string.converter_size_web
        SizePreset.Email -> R.string.converter_size_email
        SizePreset.InstagramPost -> R.string.converter_size_instagram
        SizePreset.Story -> R.string.converter_size_story
        SizePreset.WhatsappDp -> R.string.converter_size_whatsapp
        SizePreset.Passport -> R.string.converter_size_passport
        SizePreset.Custom -> R.string.converter_size_custom
    }

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Options(vm: ConverterViewModel) {
    val o = vm.options
    val enabled = !vm.running
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.converter_format), style = MaterialTheme.typography.titleSmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutFormat.entries.forEach { f -> FilterChip(o.format == f, { vm.update { it.copy(format = f) } }, { Text(f.label) }, enabled = enabled) }
        }
        if (o.format == OutFormat.Jpg || o.format == OutFormat.Webp) {
            Labelled(stringResource(R.string.converter_quality, o.quality), o.quality, 10f..100f, enabled) { v -> vm.update { it.copy(quality = v) } }
        }
        if (o.format == OutFormat.Pdf && vm.items.size > 1) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.converter_one_pdf), Modifier.weight(1f))
                Switch(o.onePdf, { on -> vm.update { it.copy(onePdf = on) } }, enabled = enabled)
            }
        }
        Text(stringResource(R.string.converter_size), style = MaterialTheme.typography.titleSmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SizePreset.entries.forEach { s -> FilterChip(o.preset == s, { vm.update { it.copy(preset = s) } }, { Text(stringResource(s.label)) }, enabled = enabled) }
        }
        if (o.preset == SizePreset.Custom) {
            Labelled(stringResource(R.string.converter_custom_edge, o.customEdge), o.customEdge, 200f..6000f, enabled) { v -> vm.update { it.copy(customEdge = v / 10 * 10) } }
        }
        Text(stringResource(R.string.converter_adjust), style = MaterialTheme.typography.titleSmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(false, { vm.update { it.copy(turns = (it.turns + 1) % 4) } }, { Text(stringResource(R.string.converter_rotate)) }, enabled = enabled, leadingIcon = { Icon(Icons.AutoMirrored.Rounded.RotateRight, null, Modifier.size(18.dp)) })
            FilterChip(o.mirror, { vm.update { it.copy(mirror = !it.mirror) } }, { Text(stringResource(R.string.converter_flip)) }, enabled = enabled, leadingIcon = { Icon(Icons.Rounded.Flip, null, Modifier.size(18.dp)) })
            FilterChip(o.grayscale, { vm.update { it.copy(grayscale = !it.grayscale) } }, { Text(stringResource(R.string.converter_grayscale)) }, enabled = enabled)
        }
        Labelled(stringResource(R.string.converter_brightness, o.brightness), o.brightness, -100f..100f, enabled) { v -> vm.update { it.copy(brightness = v) } }
        Labelled(stringResource(R.string.converter_contrast, o.contrast), o.contrast, -100f..100f, enabled) { v -> vm.update { it.copy(contrast = v) } }
    }
}

@Composable
private fun Labelled(label: String, value: Int, range: ClosedFloatingPointRange<Float>, enabled: Boolean, onChange: (Int) -> Unit) {
    Column {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
        Slider(value.toFloat(), { onChange(it.toInt()) }, valueRange = range, enabled = enabled)
    }
}
