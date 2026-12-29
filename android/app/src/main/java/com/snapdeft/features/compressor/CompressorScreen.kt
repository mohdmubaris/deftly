package com.snapdeft.features.compressor

import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Compress
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Share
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
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.work.WorkInfo
import androidx.work.WorkManager
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.data.FileKind
import com.snapdeft.core.designsystem.BannerTone
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.SnapdeftCard
import com.snapdeft.core.designsystem.EmptyState
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.OutlineButton
import com.snapdeft.core.designsystem.SizeComparison
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.files.FileSize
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
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

enum class CompState { Waiting, Working, Done, AlreadySmall, Failed }

class CompItem(val id: Long, val uri: Uri, val name: String, val kind: FileKind, val bytes: Long, val video: VideoInfo?) {
    var state by mutableStateOf(CompState.Waiting)
    var progress by mutableFloatStateOf(0f)
    var result: SaveItem? by mutableStateOf(null)
}

data class CompOptions(
    val preset: VideoPreset = VideoPreset.Balanced,
    val resolution: Int? = null,
    val removeAudio: Boolean = false,
    val format: ImageFormat = ImageFormat.Jpeg,
    val quality: Int = 70,
    val maxSide: Int? = null,
    val pdf: PdfLevel = PdfLevel.Medium,
)

class CompressorViewModel : ViewModel() {
    private val context get() = AppGraph.app
    val items = mutableStateListOf<CompItem>()
    var options by mutableStateOf(CompOptions())
        private set
    var running by mutableStateOf(false)
        private set
    var overLimit by mutableStateOf(false)
    private var nextId = 1L
    private var job: Job? = null

    fun add(uris: List<Uri>) {
        viewModelScope.launch {
            val room = (MAX_ITEMS - items.size).coerceAtLeast(0)
            overLimit = uris.size > room
            items += withContext(Dispatchers.IO) {
                uris.take(room).mapNotNull { u ->
                    val kind = FileKind.fromMime(AppGraph.files.mimeOf(u))
                    if (kind != FileKind.Video && kind != FileKind.Image && kind != FileKind.Pdf) return@mapNotNull null
                    val name = AppGraph.files.displayName(u)?.substringBeforeLast('.')?.replace(Regex("[^\\p{L}\\p{N} ._-]"), "_")?.take(60) ?: "file"
                    CompItem(nextId++, u, name, kind, AppGraph.files.sizeOf(u), if (kind == FileKind.Video) CompressorEngine.probeVideo(context, u) else null)
                }
            }
        }
    }

    fun remove(item: CompItem) { item.result?.file?.delete(); items.remove(item) }
    fun clear() { items.toList().forEach(::remove) }

    fun update(transform: (CompOptions) -> CompOptions) {
        if (running) return
        options = transform(options)
        items.forEach { it.result?.file?.delete(); it.result = null; it.state = CompState.Waiting; it.progress = 0f }
    }

    /** Null when the video can't fit under 16 MB. */
    fun plan(item: CompItem): VideoPlan? = item.video?.let { CompressorEngine.plan(it, options.preset, options.resolution, options.removeAudio) }

    fun run() {
        if (running) return
        running = true
        job = viewModelScope.launch {
            try {
                for (item in items.toList()) {
                    if (item.state == CompState.Done || item.state == CompState.AlreadySmall) continue
                    item.state = CompState.Working
                    item.progress = 0f
                    try {
                        compress(item)
                    } catch (e: CancellationException) {
                        item.state = CompState.Waiting
                        throw e
                    } catch (_: Throwable) {
                        item.state = CompState.Failed
                    }
                }
            } finally {
                running = false
            }
        }
    }

    private suspend fun compress(item: CompItem) {
        val o = options
        val (ext, mime) = when (item.kind) {
            FileKind.Video -> "mp4" to "video/mp4"
            FileKind.Pdf -> "pdf" to "application/pdf"
            else -> o.format.ext to o.format.mime
        }
        val out = AppGraph.files.newWorkFile("small", ext)
        val smaller = when (item.kind) {
            FileKind.Video -> video(item, out)
            FileKind.Pdf -> CompressorEngine.compressPdf(context, item.uri, out, o.pdf, item.bytes) { p -> item.progress = p }
            else -> CompressorEngine.compressImage(context, item.uri, out, o.format, o.quality, o.maxSide, item.bytes)
        }
        if (smaller) {
            item.result = SaveItem(out, "${item.name}-small.$ext", mime)
            item.state = CompState.Done
        } else {
            out.delete()
            item.state = CompState.AlreadySmall
        }
    }

    /** Runs in WorkManager, so it carries on (and lands in Library) if the screen goes away. */
    private suspend fun video(item: CompItem, out: File): Boolean {
        val plan = plan(item) ?: throw IllegalStateException("Too long")
        val request = VideoCompressWorker.request(item.uri, out, item.name, plan, options.removeAudio, item.bytes)
        val work = WorkManager.getInstance(context)
        CompressorJobs.attached += request.id
        var leaving = true
        try {
            work.enqueue(request)
            val end = work.getWorkInfoByIdFlow(request.id)
                .onEach { info -> info?.progress?.getInt(VideoCompressWorker.KEY_PROGRESS, 0)?.let { if (it > 0) item.progress = it / 100f } }
                .first { it != null && it.state.isFinished }
            leaving = false
            if (end?.state != WorkInfo.State.SUCCEEDED) throw IllegalStateException("Export failed")
            return item.bytes <= 0 || out.length() < item.bytes
        } finally {
            CompressorJobs.attached -= request.id
            if (leaving && userCancelled) work.cancelWorkById(request.id)
        }
    }

    private var userCancelled = false
    fun cancel() {
        userCancelled = true
        job?.invokeOnCompletion { userCancelled = false }
        job?.cancel()
    }

    override fun onCleared() { items.forEach { it.result?.file?.delete() } }

    companion object { const val MAX_ITEMS = 30 }
}

/** Compressor: videos, photos and PDFs made smaller on the device, up to 30 at a time. */
@Composable
fun CompressorScreen(action: String?, onBack: () -> Unit) {
    val vm: CompressorViewModel = viewModel()
    val saver = rememberFileSaver(ToolId.Compressor)
    val haptics = LocalHaptics.current
    val snackbar = LocalSnackbarHostState.current
    val scope = rememberCoroutineScope()
    val limit = stringResource(R.string.compressor_limit)
    val media = rememberMediaPicker(MediaKind.ImagesAndVideos, multiple = true) { vm.add(it) }
    val videos = rememberMediaPicker(MediaKind.Videos, multiple = true) { vm.add(it) }
    val images = rememberMediaPicker(MediaKind.Images, multiple = true) { vm.add(it) }
    val pdfs = rememberDocumentPicker(arrayOf("application/pdf"), multiple = true) { vm.add(it) }

    LaunchedEffect(Unit) { AppGraph.inbox.takeFiles(ToolId.Compressor).takeIf { it.isNotEmpty() }?.let(vm::add) }
    LaunchedEffect(vm.overLimit) { if (vm.overLimit) { snackbar.showSnackbar(limit); vm.overLimit = false } }
    LaunchedEffect(vm.running) { if (!vm.running && vm.items.any { it.state == CompState.Done }) haptics.success() }

    ToolScaffold(
        title = stringResource(R.string.tool_compressor),
        onBack = onBack,
        actions = {
            if (vm.items.isNotEmpty()) {
                TextButton(onClick = { media.pick() }, enabled = !vm.running) { Text(stringResource(R.string.compressor_add_more)) }
                TextButton(onClick = { vm.clear() }, enabled = !vm.running) { Text(stringResource(R.string.action_clear)) }
            }
        },
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (vm.items.isEmpty()) {
                EmptyState(Icons.Rounded.Compress, stringResource(R.string.compressor_empty_title), stringResource(R.string.compressor_empty_body))
                GradientButton(stringResource(R.string.compressor_pick_video), { videos.pick() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Movie)
                OutlineButton(stringResource(R.string.compressor_pick_images), { images.pick() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Image)
                OutlineButton(stringResource(R.string.compressor_pick_pdf), { pdfs.pick() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.PictureAsPdf)
                return@Column
            }
            Options(vm)
            val done = vm.items.filter { it.state == CompState.Done }
            val pending = vm.items.any { it.state == CompState.Waiting || it.state == CompState.Failed }
            if (vm.running) {
                OutlineButton(stringResource(R.string.compressor_cancel), { vm.cancel() }, Modifier.fillMaxWidth())
                if (vm.items.any { it.kind == FileKind.Video }) Text(stringResource(R.string.compressor_background_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            } else {
                if (pending) GradientButton(stringResource(if (vm.items.size > 1) R.string.compressor_start_all else R.string.compressor_start), { vm.run() }, Modifier.fillMaxWidth(), icon = Icons.Rounded.Compress)
                if (done.isNotEmpty()) {
                    if (done.size > 1) SizeComparison(done.sumOf { it.bytes }, done.sumOf { it.result?.file?.length() ?: 0L })
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        GradientButton(
                            stringResource(if (done.size > 1) R.string.compressor_save_all else R.string.compressor_save),
                            {
                                scope.launch {
                                    // Save a copy, so the result can still be shared or saved elsewhere.
                                    val copies = withContext(Dispatchers.IO) {
                                        done.mapNotNull { it.result }.map { r -> r.copy(file = r.file.copyTo(AppGraph.files.newWorkFile("save", r.file.extension), true)) }
                                    }
                                    saver.saveAll(copies)
                                }
                            },
                            Modifier.weight(1f), height = 48.dp,
                        )
                        OutlineButton(stringResource(R.string.compressor_share), { saver.share(done.mapNotNull { it.result }) }, Modifier.weight(1f), icon = Icons.Rounded.Share)
                    }
                }
            }
            vm.items.forEach { ItemRow(vm, it) }
        }
    }
}

@Composable
private fun ItemRow(vm: CompressorViewModel, item: CompItem) {
    SnapdeftCard(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            IconTile(
                when (item.kind) { FileKind.Video -> Icons.Rounded.Movie; FileKind.Pdf -> Icons.Rounded.PictureAsPdf; else -> Icons.Rounded.Image },
                size = 40.dp,
            )
            Column(Modifier.weight(1f)) {
                Text(item.name, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val result = item.result
                val secondary = Snapdeft.colors.ink2
                when (item.state) {
                    CompState.Done -> if (result != null) SizeComparison(item.bytes, result.file.length())
                    CompState.AlreadySmall -> Text(stringResource(R.string.compressor_bigger), style = MaterialTheme.typography.bodySmall, color = secondary)
                    CompState.Failed -> Text(stringResource(R.string.compressor_status_failed), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.danger)
                    CompState.Working -> Text(stringResource(R.string.compressor_status_working), style = MaterialTheme.typography.bodySmall, color = secondary)
                    CompState.Waiting -> {
                        val estimate = vm.plan(item)?.let { stringResource(R.string.compressor_estimate, FileSize.format(minOf(it.estimatedBytes, item.bytes.takeIf { b -> b > 0 } ?: Long.MAX_VALUE))) }
                        Text(listOfNotNull(FileSize.format(item.bytes), estimate).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = secondary)
                    }
                }
            }
            IconButton(onClick = { vm.remove(item) }, enabled = !vm.running) { Icon(Icons.Rounded.Close, stringResource(R.string.compressor_remove)) }
        }
        if (item.state == CompState.Working) {
            if (item.progress > 0f) LinearProgressIndicator({ item.progress }, Modifier.fillMaxWidth().padding(top = 8.dp))
            else LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 8.dp))
        }
        if (item.kind == FileKind.Video && item.video != null && vm.plan(item) == null) {
            InfoBanner(stringResource(R.string.compressor_too_long), Modifier.padding(top = 8.dp), BannerTone.Warning)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Options(vm: CompressorViewModel) {
    val o = vm.options
    val enabled = !vm.running
    val kinds = vm.items.map { it.kind }.toSet()

    @Composable
    fun <T> Choices(values: List<T>, current: T, label: @Composable (T) -> String, pick: (T) -> Unit) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            values.forEach { v -> FilterChip(v == current, { pick(v) }, { Text(label(v)) }, enabled = enabled) }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (FileKind.Video in kinds) {
            Text(stringResource(R.string.compressor_kind_video), style = MaterialTheme.typography.titleSmall)
            Choices(VideoPreset.entries, o.preset, {
                stringResource(
                    when (it) {
                        VideoPreset.High -> R.string.compressor_preset_high
                        VideoPreset.Balanced -> R.string.compressor_preset_balanced
                        VideoPreset.Small -> R.string.compressor_preset_small
                        VideoPreset.Fit16 -> R.string.compressor_preset_whatsapp
                    },
                )
            }) { p -> vm.update { it.copy(preset = p) } }
            Text(stringResource(R.string.compressor_resolution), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
            Choices(listOf(null, 1080, 720, 480), o.resolution, { if (it == null) stringResource(R.string.compressor_res_original) else "${it}p" }) { r -> vm.update { it.copy(resolution = r) } }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.compressor_remove_audio), Modifier.weight(1f))
                Switch(o.removeAudio, { on -> vm.update { it.copy(removeAudio = on) } }, enabled = enabled)
            }
        }
        if (FileKind.Image in kinds) {
            Text(stringResource(R.string.compressor_kind_images), style = MaterialTheme.typography.titleSmall)
            Choices(ImageFormat.entries, o.format, { stringResource(if (it == ImageFormat.Jpeg) R.string.compressor_format_jpeg else R.string.compressor_format_webp) }) { f -> vm.update { it.copy(format = f) } }
            Text(stringResource(R.string.compressor_quality, o.quality), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
            Slider(o.quality.toFloat(), { v -> vm.update { it.copy(quality = v.toInt()) } }, valueRange = 20f..95f, enabled = enabled)
            Text(stringResource(R.string.compressor_max_size), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2)
            Choices(listOf(null, 2560, 1920, 1280), o.maxSide, { if (it == null) stringResource(R.string.compressor_size_original) else "$it px" }) { s -> vm.update { it.copy(maxSide = s) } }
        }
        if (FileKind.Pdf in kinds) {
            Text(stringResource(R.string.compressor_kind_pdf), style = MaterialTheme.typography.titleSmall)
            Choices(PdfLevel.entries, o.pdf, {
                stringResource(
                    when (it) {
                        PdfLevel.Light -> R.string.compressor_pdf_light
                        PdfLevel.Medium -> R.string.compressor_pdf_medium
                        PdfLevel.Strong -> R.string.compressor_pdf_strong
                    },
                )
            }) { l -> vm.update { it.copy(pdf = l) } }
            Text(stringResource(R.string.compressor_pdf_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
        }
    }
}
