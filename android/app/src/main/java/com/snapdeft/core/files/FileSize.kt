package com.snapdeft.core.files

import java.text.NumberFormat
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * File size formatting with SI units (1 kB = 1000 B), matching Android's own
 * `Formatter.formatFileSize` since Android 8 and how messaging apps state their limits.
 */
object FileSize {
    const val KB = 1000L
    const val MB = 1000L * 1000L
    const val GB = 1000L * 1000L * 1000L

    /** e.g. 0 → "0 B", 999 → "999 B", 1_234 → "1.2 kB", 15_900_000 → "15.9 MB". */
    fun format(bytes: Long, locale: Locale = Locale.getDefault()): String {
        val nf = NumberFormat.getNumberInstance(locale)
        val b = abs(bytes)
        val (value, unit) = when {
            b < KB -> return "${nf.format(bytes)} B"
            b < MB -> bytes.toDouble() / KB to "kB"
            b < GB -> bytes.toDouble() / MB to "MB"
            else -> bytes.toDouble() / GB to "GB"
        }
        nf.maximumFractionDigits = if (abs(value) >= 100) 0 else 1
        nf.minimumFractionDigits = 0
        return "${nf.format(value)} $unit"
    }

    /** Percentage saved going from [before] to [after], clamped to 0..100. */
    fun savedPercent(before: Long, after: Long): Int {
        if (before <= 0) return 0
        val pct = ((before - after).toDouble() / before * 100).roundToInt()
        return pct.coerceIn(0, 100)
    }

    fun megabytes(mb: Double): Long = (mb * MB).toLong()
}
