package com.snapdeft.features.converter

import kotlin.math.roundToInt

/** Pure sizing maths for the image converter. */
object ResizeMath {
    data class Size(val width: Int, val height: Int)

    const val MM_PER_INCH = 25.4

    /** Pixels for a physical size at [dpi] (e.g. passport 35×45 mm @ 300 dpi → 413×531). */
    fun mmToPx(mm: Double, dpi: Int): Int = (mm / MM_PER_INCH * dpi).roundToInt()

    fun physical(widthMm: Double, heightMm: Double, dpi: Int) = Size(mmToPx(widthMm, dpi), mmToPx(heightMm, dpi))

    /** Fit inside [maxW]×[maxH] keeping aspect ratio; never upscales. */
    fun fitWithin(src: Size, maxW: Int, maxH: Int): Size {
        if (src.width <= maxW && src.height <= maxH) return src
        val scale = minOf(maxW.toDouble() / src.width, maxH.toDouble() / src.height)
        return Size(maxOf(1, (src.width * scale).roundToInt()), maxOf(1, (src.height * scale).roundToInt()))
    }

    /** Scale by a long-edge target, keeping aspect ratio. */
    fun longEdge(src: Size, edge: Int): Size =
        if (src.width >= src.height) fitWithin(src, edge, Int.MAX_VALUE) else fitWithin(src, Int.MAX_VALUE, edge)

    /** Centre crop rectangle (left, top, width, height) to reach [ratioW]:[ratioH]. */
    fun centerCrop(src: Size, ratioW: Int, ratioH: Int): IntArray {
        val target = ratioW.toDouble() / ratioH
        val current = src.width.toDouble() / src.height
        return if (current > target) {
            val w = (src.height * target).roundToInt()
            intArrayOf((src.width - w) / 2, 0, w, src.height)
        } else {
            val h = (src.width / target).roundToInt()
            intArrayOf(0, (src.height - h) / 2, src.width, h)
        }
    }

    /** Sample size for BitmapFactory so the decoded image is at least [reqW]×[reqH]. */
    fun inSampleSize(src: Size, reqW: Int, reqH: Int): Int {
        var s = 1
        while (src.width / (s * 2) >= reqW && src.height / (s * 2) >= reqH) s *= 2
        return s
    }
}
