package com.snapdeft.features.pdfeditor

import android.content.Context
import android.graphics.Bitmap
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File

/** The open document: sources, the working page list, undo history and page rendering. */
class PdfSession {
    var sources by mutableStateOf<List<PdfSource>>(emptyList())
        private set
    var pages by mutableStateOf<List<PageRef>>(emptyList())
        private set
    var current by mutableIntStateOf(0)
    var dirty by mutableStateOf(false)
        private set
    var canUndo by mutableStateOf(false)
        private set

    private val renderers = mutableMapOf<Int, PageRenderer>()
    private val history = ArrayDeque<List<PageRef>>()
    val cache = PageCache()

    val isOpen: Boolean get() = pages.isNotEmpty()
    val title: String get() = sources.firstOrNull()?.name?.substringBeforeLast('.') ?: ""

    /** Adds every page of [file]; the first call opens the document, later calls merge. */
    suspend fun addPdf(file: File, name: String) {
        val renderer = PageRenderer(file)
        val index = sources.size
        renderers[index] = renderer
        val count = renderer.pageCount
        val refs = (0 until count).map { i -> PageRef(PdfIds.next(), index, i, aspect = renderer.aspect(i)) }
        sources = sources + PdfSource(file, name, count)
        if (pages.isNotEmpty()) snapshot()
        pages = pages + refs
        if (index > 0) dirty = true
    }

    suspend fun render(ref: PageRef, widthPx: Int): Bitmap? {
        val key = "${ref.source}:${ref.pageIndex}:$widthPx"
        cache.get(key)?.let { return it }
        val r = renderers[ref.source] ?: return null
        return runCatching { r.render(ref.pageIndex, widthPx) }.getOrNull()?.also { cache.put(key, it) }
    }

    private fun snapshot() {
        history.addLast(pages)
        while (history.size > 60) history.removeFirst()
        canUndo = true
    }

    private fun commit(newPages: List<PageRef>) {
        snapshot()
        pages = newPages
        dirty = true
        current = current.coerceIn(0, (pages.size - 1).coerceAtLeast(0))
    }

    fun undo() {
        val prev = history.removeLastOrNull() ?: return
        pages = prev
        canUndo = history.isNotEmpty()
        current = current.coerceIn(0, (pages.size - 1).coerceAtLeast(0))
    }

    fun updateAnnotations(key: Long, transform: (List<Annotation>) -> List<Annotation>) {
        commit(pages.map { if (it.key == key) it.copy(annotations = transform(it.annotations)) else it })
    }

    fun rotate(key: Long) = commit(pages.map { if (it.key == key) it.copy(rotation = (it.rotation + 90) % 360) else it })

    /** Returns false when [key] is the last page (a PDF needs one page). */
    fun delete(key: Long): Boolean {
        if (pages.size <= 1) return false
        commit(pages.filterNot { it.key == key })
        return true
    }

    fun move(from: Int, to: Int) {
        val moved = AnnotationGeometry.move(pages, from, to)
        if (moved !== pages) {
            commit(moved)
            if (current == from) current = to.coerceIn(0, pages.lastIndex)
        }
    }

    fun markSaved() { dirty = false }

    fun close() {
        renderers.values.forEach { it.close() }
        renderers.clear()
        cache.clear()
    }

    companion object {
        fun workDir(context: Context): File = File(context.cacheDir, "work").apply { mkdirs() }
    }
}
