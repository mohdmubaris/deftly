package com.snapdeft.features.background

import android.graphics.Bitmap
import android.graphics.PointF
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.snapdeft.AppGraph
import com.snapdeft.core.network.ApiException
import com.snapdeft.core.network.GenerateBackgroundRequest
import com.snapdeft.core.ui.SaveItem
import com.snapdeft.core.ui.userMessage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.max

enum class ItemState { Pending, Working, Ready, Failed }

/** One image in the batch. The mask is kept at the decoded size; the source is decoded on demand. */
class BgItem(val id: Long, val uri: Uri, val name: String) {
    var state by mutableStateOf(ItemState.Pending)
    var mask: Bitmap? by mutableStateOf(null)
    var thumb: Bitmap? by mutableStateOf(null)
    var error: String? by mutableStateOf(null)
    /** Processed with the ✦ AI (server) model. */
    var usedAi by mutableStateOf(false)
}

sealed interface BgEvent {
    data class Message(val text: String) : BgEvent
    /** 403 from the AI endpoints: show the plans upsell. */
    data object Upsell : BgEvent
}

class BackgroundViewModel : ViewModel() {
    private val context get() = AppGraph.app

    val items = mutableStateListOf<BgItem>()
    var selectedId by mutableStateOf<Long?>(null)
        private set
    var style by mutableStateOf(BgStyle())
        private set
    var aiMode by mutableStateOf(false)
    var busy by mutableStateOf<String?>(null)

    /** Preview-sized source + mask of the selected item, and the rendered preview. */
    var previewSource: Bitmap? by mutableStateOf(null)
        private set
    var previewMask: Bitmap? by mutableStateOf(null)
        private set
    var preview: Bitmap? by mutableStateOf(null)
        private set
    /** Bumped after every brush dab so the refine canvas redraws. */
    var maskVersion by mutableIntStateOf(0)
        private set
    var canUndo by mutableStateOf(false)
        private set

    private var fullSource: Bitmap? = null
    private var background: Bitmap? = null
    private val undo = ArrayDeque<Bitmap>()
    private val events = Channel<BgEvent>(Channel.BUFFERED)
    val eventFlow = events.receiveAsFlow()
    private var nextId = 1L
    private var processing: Job? = null
    private var renderJob: Job? = null
    private val renderLock = Mutex()

    val selected: BgItem? get() = items.firstOrNull { it.id == selectedId }

    private fun maxSide(): Int = if (items.size <= 3) 2048 else 1536

    fun add(uris: List<Uri>) {
        val room = MAX_ITEMS - items.size
        if (room <= 0) { events.trySend(BgEvent.Message(context.getString(com.snapdeft.R.string.background_limit))); return }
        if (uris.size > room) events.trySend(BgEvent.Message(context.getString(com.snapdeft.R.string.background_limit)))
        uris.take(room).forEach { uri ->
            val name = AppGraph.files.displayName(uri)?.substringBeforeLast('.') ?: "image"
            items += BgItem(nextId++, uri, name)
        }
        if (selectedId == null) items.firstOrNull()?.let { select(it.id) }
        processQueue()
    }

    fun remove(item: BgItem) {
        items.remove(item)
        if (selectedId == item.id) {
            selectedId = null
            previewSource = null; previewMask = null; preview = null; fullSource = null
            items.firstOrNull()?.let { select(it.id) }
        }
    }

    private fun processQueue() {
        if (processing?.isActive == true) return
        processing = viewModelScope.launch {
            while (true) {
                val next = items.firstOrNull { it.state == ItemState.Pending } ?: break
                process(next, ai = aiMode)
            }
        }
    }

    private suspend fun process(item: BgItem, ai: Boolean) {
        item.state = ItemState.Working
        item.error = null
        try {
            val source = BackgroundEngine.decode(context, item.uri, maxSide())
            val mask = if (ai) aiMask(source) else BackgroundEngine.segment(source)
            item.mask = mask
            item.usedAi = ai
            item.thumb = withContext(Dispatchers.Default) {
                val small = BackgroundEngine.scaleDown(source, 256)
                BackgroundEngine.render(small, Bitmap.createScaledBitmap(mask, small.width, small.height, true), BgStyle())
            }
            item.state = ItemState.Ready
            if (item.id == selectedId) loadSelected(source)
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: ApiException) {
            item.state = ItemState.Failed
            item.error = e.userMessage(context)
            if (e.code == ApiException.CODE_FORBIDDEN) events.trySend(BgEvent.Upsell) else events.trySend(BgEvent.Message(item.error!!))
        } catch (e: NoSubjectException) {
            item.state = ItemState.Failed
            item.error = context.getString(com.snapdeft.R.string.background_no_subject)
        } catch (e: Throwable) {
            item.state = ItemState.Failed
            item.error = context.getString(com.snapdeft.R.string.background_failed)
        }
    }

    private suspend fun aiMask(source: Bitmap): Bitmap {
        val file = AppGraph.files.writeWork(BackgroundEngine.jpegBytes(source, 92), "bg-ai", "jpg")
        try {
            val png = AppGraph.api.removeBackground(file, "image/jpeg")
            return withContext(Dispatchers.Default) { BackgroundEngine.maskFromCutout(png, source.width, source.height) }
        } finally {
            file.delete()
        }
    }

    /** Re-runs the selected (or failed) item with the ✦ AI model. Caller gates with AiGate. */
    fun redoWithAi(item: BgItem) {
        viewModelScope.launch {
            busy = context.getString(com.snapdeft.R.string.background_processing)
            process(item, ai = true)
            busy = null
        }
    }

    fun retry(item: BgItem) {
        item.state = ItemState.Pending
        processQueue()
    }

    fun select(id: Long) {
        selectedId = id
        undo.clear(); canUndo = false
        val item = selected ?: return
        if (item.state != ItemState.Ready) { previewSource = null; preview = null; return }
        viewModelScope.launch {
            runCatching { BackgroundEngine.decode(context, item.uri, maxSide()) }.onSuccess { loadSelected(it) }
        }
    }

    private suspend fun loadSelected(source: Bitmap) {
        val mask = selected?.mask ?: return
        fullSource = source
        withContext(Dispatchers.Default) {
            val ps = BackgroundEngine.scaleDown(source, PREVIEW_SIDE)
            previewSource = ps
            previewMask = Bitmap.createScaledBitmap(mask, ps.width, ps.height, true).copy(Bitmap.Config.ALPHA_8, true)
        }
        rerender()
    }

    fun updateStyle(transform: (BgStyle) -> BgStyle) {
        val old = style
        style = transform(old)
        if (style.imageFile != old.imageFile) background = null
        rerender()
    }

    private fun rerender(debounceMs: Long = 0) {
        renderJob?.cancel()
        renderJob = viewModelScope.launch {
            if (debounceMs > 0) delay(debounceMs)
            val ps = previewSource ?: return@launch
            val pm = previewMask ?: return@launch
            val s = style
            renderLock.withLock {
                val bg = loadBackground(s, PREVIEW_SIDE)
                preview = withContext(Dispatchers.Default) { BackgroundEngine.render(ps, pm, s, bg, maxOutputSide = PREVIEW_SIDE) }
            }
        }
    }

    private suspend fun loadBackground(s: BgStyle, side: Int): Bitmap? {
        if (s.kind != BgKind.Image) return null
        val f = s.imageFile ?: return null
        background?.let { if (max(it.width, it.height) >= side || side <= PREVIEW_SIDE) return it }
        return runCatching { BackgroundEngine.decode(context, Uri.fromFile(f), side) }.getOrNull().also { background = it }
    }

    // ---- Refine brush --------------------------------------------------------------------

    fun beginStroke() {
        val mask = selected?.mask ?: return
        undo.addLast(mask.copy(Bitmap.Config.ALPHA_8, true))
        while (undo.size > 12) undo.removeFirst()
        canUndo = true
    }

    /** [from]/[to] in preview coordinates. */
    fun stroke(from: PointF, to: PointF, radiusPreview: Float, erase: Boolean) {
        val pm = previewMask ?: return
        val mask = selected?.mask ?: return
        BackgroundEngine.brushLine(pm, from, to, radiusPreview, erase)
        val k = mask.width / pm.width.toFloat()
        BackgroundEngine.brushLine(mask, PointF(from.x * k, from.y * k), PointF(to.x * k, to.y * k), radiusPreview * k, erase)
        maskVersion++
    }

    fun endStroke() {
        selected?.let { refreshThumb(it) }
        rerender()
    }

    fun undo() {
        val item = selected ?: return
        val prev = undo.removeLastOrNull() ?: return
        item.mask = prev
        canUndo = undo.isNotEmpty()
        previewSource?.let { ps -> previewMask = Bitmap.createScaledBitmap(prev, ps.width, ps.height, true).copy(Bitmap.Config.ALPHA_8, true) }
        maskVersion++
        refreshThumb(item)
        rerender()
    }

    private fun refreshThumb(item: BgItem) {
        val ps = previewSource ?: return
        val pm = previewMask ?: return
        viewModelScope.launch(Dispatchers.Default) {
            val small = BackgroundEngine.scaleDown(ps, 256)
            item.thumb = BackgroundEngine.render(small, Bitmap.createScaledBitmap(pm, small.width, small.height, true), BgStyle())
        }
    }

    // ---- Backgrounds ----------------------------------------------------------------------

    fun setImageBackground(uri: Uri) {
        viewModelScope.launch {
            val file = runCatching { AppGraph.files.importToWork(uri, "jpg") }.getOrNull() ?: return@launch
            updateStyle { it.copy(kind = BgKind.Image, imageFile = file) }
        }
    }

    /** ✦ AI background from a prompt. Caller gates with AiGate (AiBackgrounds). */
    fun generateBackground(prompt: String, aiStyle: String) {
        viewModelScope.launch {
            busy = context.getString(com.snapdeft.R.string.background_ai_generating)
            try {
                val size = when (style.canvas) {
                    CanvasPreset.Portrait, CanvasPreset.Story -> "1024x1536"
                    else -> "1024x1024"
                }
                val bytes = AppGraph.api.generateBackground(GenerateBackgroundRequest(prompt.ifBlank { "soft studio backdrop" }, aiStyle, size))
                val file = AppGraph.files.writeWork(bytes, "bg-gen", "png")
                updateStyle { it.copy(kind = BgKind.Image, imageFile = file) }
            } catch (e: kotlinx.coroutines.CancellationException) {
                throw e
            } catch (e: ApiException) {
                if (e.code == ApiException.CODE_FORBIDDEN) events.trySend(BgEvent.Upsell) else events.trySend(BgEvent.Message(e.userMessage(context)))
            } catch (e: Throwable) {
                events.trySend(BgEvent.Message(context.getString(com.snapdeft.R.string.background_failed)))
            } finally {
                busy = null
            }
        }
    }

    // ---- Export ---------------------------------------------------------------------------

    /** Renders [targets] at full size into work files. */
    suspend fun export(targets: List<BgItem>): List<SaveItem> {
        val s = style
        val png = s.transparent
        val out = mutableListOf<SaveItem>()
        busy = context.getString(com.snapdeft.R.string.background_saving)
        try {
            for (item in targets) {
                val mask = item.mask ?: continue
                val source = if (item.id == selectedId && fullSource != null) fullSource!! else BackgroundEngine.decode(context, item.uri, maxSide())
                val m = if (mask.width != source.width || mask.height != source.height) Bitmap.createScaledBitmap(mask, source.width, source.height, true) else mask
                val bg = loadBackground(s, 4096)
                val result = withContext(Dispatchers.Default) { BackgroundEngine.render(source, m, s, bg) }
                val ext = if (png) "png" else "jpg"
                val file = File(AppGraph.files.workDir(), "${item.name}-cutout-${System.nanoTime()}.$ext")
                BackgroundEngine.write(result, file, png)
                result.recycle()
                out += SaveItem(file, "${item.name}-snapdeft.$ext", if (png) "image/png" else "image/jpeg")
            }
        } finally {
            busy = null
        }
        return out
    }

    val readyItems: List<BgItem> get() = items.filter { it.state == ItemState.Ready }

    companion object {
        const val MAX_ITEMS = 30
        const val PREVIEW_SIDE = 1024
    }
}
