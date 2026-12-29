package com.snapdeft.features.pdfeditor

import java.io.File

/**
 * PDF Studio model. Annotation coordinates are normalised (0..1) to the page as it is *displayed*
 * by PdfRenderer (i.e. with the page's original /Rotate applied, before any user rotation).
 */
sealed interface Annotation {
    val id: Long

    /** A freehand stroke. [width] is relative to the page width. */
    data class Ink(
        override val id: Long,
        val points: List<Pt>,
        val color: Int,
        val width: Float,
        val highlighter: Boolean = false,
    ) : Annotation

    /** A saved signature PNG placed with its centre at ([cx], [cy]); [w] is relative to page width. */
    data class Signature(
        override val id: Long,
        val file: File,
        val aspect: Float,
        val cx: Float,
        val cy: Float,
        val w: Float,
    ) : Annotation

    /** A text box with its top-left at ([x], [y]); [size] is relative to page width. */
    data class Text(
        override val id: Long,
        val text: String,
        val x: Float,
        val y: Float,
        val size: Float,
        val color: Int,
    ) : Annotation
}

data class Pt(val x: Float, val y: Float)

/** One page in the working document: where it comes from and what the user did to it. */
data class PageRef(
    val key: Long,
    /** Index into [PdfSession.sources]. */
    val source: Int,
    val pageIndex: Int,
    /** Extra clockwise rotation chosen by the user (0/90/180/270). */
    val rotation: Int = 0,
    val annotations: List<Annotation> = emptyList(),
    /** Displayed aspect (width / height) of the page before user rotation. */
    val aspect: Float = 0.707f,
)

/** A PDF the session reads pages from (the opened file, merged files, generated PDFs). */
data class PdfSource(val file: File, val name: String, val pageCount: Int)

enum class EditTool { View, Pen, Highlighter, Text, Signature, Select }

object PdfIds {
    private var next = System.currentTimeMillis()
    @Synchronized fun next(): Long = ++next
}

/** Hit-testing and geometry helpers (pure, unit-testable). */
object AnnotationGeometry {
    /** Bounding box (l, t, r, b) in normalised page coordinates for movable annotations. */
    fun bounds(a: Annotation, pageAspect: Float): FloatArray? = when (a) {
        is Annotation.Signature -> {
            val h = a.w / a.aspect * pageAspect
            floatArrayOf(a.cx - a.w / 2, a.cy - h / 2, a.cx + a.w / 2, a.cy + h / 2)
        }
        is Annotation.Text -> {
            val lines = a.text.lines()
            val longest = lines.maxOfOrNull { it.length } ?: 1
            val w = (longest * a.size * 0.55f).coerceAtLeast(a.size)
            val h = lines.size * a.size * 1.25f * pageAspect
            floatArrayOf(a.x, a.y, a.x + w, a.y + h)
        }
        is Annotation.Ink -> null
    }

    fun hit(annotations: List<Annotation>, x: Float, y: Float, pageAspect: Float, slop: Float = 0.02f): Annotation? =
        annotations.lastOrNull { a ->
            val b = bounds(a, pageAspect) ?: return@lastOrNull false
            x >= b[0] - slop && x <= b[2] + slop && y >= b[1] - slop && y <= b[3] + slop
        }

    fun moved(a: Annotation, dx: Float, dy: Float): Annotation = when (a) {
        is Annotation.Signature -> a.copy(cx = (a.cx + dx).coerceIn(0f, 1f), cy = (a.cy + dy).coerceIn(0f, 1f))
        is Annotation.Text -> a.copy(x = (a.x + dx).coerceIn(0f, 0.98f), y = (a.y + dy).coerceIn(0f, 0.98f))
        is Annotation.Ink -> a.copy(points = a.points.map { Pt(it.x + dx, it.y + dy) })
    }

    /** Moves the page at [from] to [to] (clamped), returning a new list. */
    fun <T> move(list: List<T>, from: Int, to: Int): List<T> {
        if (from !in list.indices) return list
        val target = to.coerceIn(0, list.lastIndex)
        if (from == target) return list
        return list.toMutableList().apply { add(target, removeAt(from)) }
    }
}
