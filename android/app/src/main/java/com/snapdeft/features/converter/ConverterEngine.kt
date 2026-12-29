package com.snapdeft.features.converter

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import com.snapdeft.features.background.BackgroundEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.coroutines.coroutineContext
import kotlin.math.min
import kotlin.math.roundToInt

enum class OutFormat(val label: String, val ext: String, val mime: String, val lossy: Boolean, val alpha: Boolean) {
    Jpg("JPG", "jpg", "image/jpeg", true, false),
    Png("PNG", "png", "image/png", false, true),
    Webp("WebP", "webp", "image/webp", true, true),
    Pdf("PDF", "pdf", "application/pdf", true, false),
    Ico("ICO", "ico", "image/x-icon", false, true),
    Bmp("BMP", "bmp", "image/bmp", false, false),
}

enum class SizePreset(val width: Int, val height: Int, val crop: Boolean) {
    Original(0, 0, false),
    Web(1920, 1920, false),
    Email(1280, 1280, false),
    InstagramPost(1080, 1350, true),
    Story(1080, 1920, true),
    WhatsappDp(640, 640, true),
    Passport(413, 531, true),
    Custom(0, 0, false),
}

data class ConvertOptions(
    val format: OutFormat = OutFormat.Jpg,
    val quality: Int = 85,
    val preset: SizePreset = SizePreset.Original,
    /** Longest side for [SizePreset.Custom]. */
    val customEdge: Int = 1600,
    /** Clockwise quarter turns. */
    val turns: Int = 0,
    val mirror: Boolean = false,
    /** −100…100 */
    val brightness: Int = 0,
    val contrast: Int = 0,
    val grayscale: Boolean = false,
    val onePdf: Boolean = true,
)

/** On-device image conversion. Re-encoding drops EXIF, so location data never survives. */
object ConverterEngine {
    private const val MAX_EDGE = 8192
    private const val PDF_DPI = 200

    /** Decodes a photo, or every page of a PDF (max 100 pages), one bitmap at a time. */
    suspend fun forEachSource(context: Context, uri: Uri, mime: String?, maxEdge: Int = MAX_EDGE, firstOnly: Boolean = false, block: suspend (Bitmap, Int) -> Unit) {
        if (mime == "application/pdf") {
            val pfd = context.contentResolver.openFileDescriptor(uri, "r") ?: throw IllegalArgumentException("Can't read PDF")
            pfd.use { descriptor ->
                PdfRenderer(descriptor).use { pdf ->
                    for (i in 0 until if (firstOnly) 1 else min(pdf.pageCount, 100)) {
                        coroutineContext.ensureActive()
                        val bmp = pdf.openPage(i).use { page ->
                            val scale = min(PDF_DPI / 72f, maxEdge.toFloat() / maxOf(page.width, page.height))
                            Bitmap.createBitmap((page.width * scale).roundToInt().coerceAtLeast(1), (page.height * scale).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888).also {
                                it.eraseColor(Color.WHITE)
                                page.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                            }
                        }
                        block(bmp, i)
                    }
                }
            }
        } else {
            block(BackgroundEngine.decode(context, uri, maxEdge), 0)
        }
    }

    /** Rotate, crop to the preset's shape, resize and adjust colour. */
    fun edit(src: Bitmap, o: ConvertOptions): Bitmap {
        val turned = if (o.turns % 4 == 0 && !o.mirror) src else {
            val m = Matrix().apply { postRotate(90f * (o.turns % 4)); if (o.mirror) postScale(-1f, 1f) }
            Bitmap.createBitmap(src, 0, 0, src.width, src.height, m, true)
        }
        val size = ResizeMath.Size(turned.width, turned.height)
        val crop = if (o.preset.crop) ResizeMath.centerCrop(size, o.preset.width, o.preset.height) else intArrayOf(0, 0, size.width, size.height)
        val cropped = ResizeMath.Size(crop[2], crop[3])
        val target = when {
            o.preset.crop -> ResizeMath.Size(o.preset.width, o.preset.height)
            o.preset == SizePreset.Custom -> ResizeMath.longEdge(cropped, o.customEdge)
            o.preset == SizePreset.Original -> cropped
            else -> ResizeMath.fitWithin(cropped, o.preset.width, o.preset.height)
        }
        val out = Bitmap.createBitmap(target.width, target.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        if (!o.format.alpha) canvas.drawColor(Color.WHITE)
        val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG).apply { colorFilter = colour(o) }
        // Halve in steps first: one big downscale would shimmer.
        var from = turned
        var rect = Rect(crop[0], crop[1], crop[0] + crop[2], crop[1] + crop[3])
        while (rect.width() / 2 >= target.width && rect.height() / 2 >= target.height && rect.width() > 2 && rect.height() > 2) {
            val half = Bitmap.createBitmap(rect.width() / 2, rect.height() / 2, Bitmap.Config.ARGB_8888)
            Canvas(half).drawBitmap(from, rect, Rect(0, 0, half.width, half.height), Paint(Paint.FILTER_BITMAP_FLAG))
            if (from !== src && from !== turned) from.recycle()
            from = half
            rect = Rect(0, 0, half.width, half.height)
        }
        canvas.drawBitmap(from, rect, Rect(0, 0, target.width, target.height), paint)
        if (from !== src) from.recycle()
        if (turned !== src && turned !== from) turned.recycle()
        return out
    }

    private fun colour(o: ConvertOptions): ColorMatrixColorFilter? {
        if (o.brightness == 0 && o.contrast == 0 && !o.grayscale) return null
        val c = 1f + o.contrast / 100f
        val b = o.brightness * 1.27f + 127.5f * (1f - c)
        val m = ColorMatrix(floatArrayOf(c, 0f, 0f, 0f, b, 0f, c, 0f, 0f, b, 0f, 0f, c, 0f, b, 0f, 0f, 0f, 1f, 0f))
        if (o.grayscale) m.preConcat(ColorMatrix().apply { setSaturation(0f) })
        return ColorMatrixColorFilter(m)
    }

    suspend fun write(bmp: Bitmap, o: ConvertOptions, out: File) = withContext(Dispatchers.IO) {
        when (o.format) {
            OutFormat.Jpg -> compress(bmp, Bitmap.CompressFormat.JPEG, o.quality, out)
            OutFormat.Png -> compress(bmp, Bitmap.CompressFormat.PNG, 100, out)
            OutFormat.Webp -> compress(
                bmp,
                if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else @Suppress("DEPRECATION") Bitmap.CompressFormat.WEBP,
                o.quality, out,
            )
            OutFormat.Pdf -> PdfWriter(out).use { it.add(bmp) }
            OutFormat.Ico -> out.writeBytes(ico(bmp))
            OutFormat.Bmp -> writeBmp(bmp, out)
        }
    }

    private fun compress(bmp: Bitmap, f: Bitmap.CompressFormat, q: Int, out: File) {
        FileOutputStream(out).use { check(bmp.compress(f, q.coerceIn(10, 100), it)) { "Encode failed" } }
    }

    /** ICO with PNG images at the standard favicon sizes. */
    internal fun ico(src: Bitmap): ByteArray {
        val images = listOf(16, 32, 48, 256).map { s ->
            val square = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
            val k = min(s.toFloat() / src.width, s.toFloat() / src.height)
            val w = (src.width * k).roundToInt().coerceAtLeast(1)
            val h = (src.height * k).roundToInt().coerceAtLeast(1)
            Canvas(square).drawBitmap(src, null, Rect((s - w) / 2, (s - h) / 2, (s - w) / 2 + w, (s - h) / 2 + h), Paint(Paint.FILTER_BITMAP_FLAG))
            s to ByteArrayOutputStream().also { square.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        }
        return icoContainer(images)
    }

    /** Row by row, so a large photo doesn't need a second full copy in memory. */
    private fun writeBmp(bmp: Bitmap, out: File) {
        val stride = (bmp.width * 3 + 3) / 4 * 4
        FileOutputStream(out).buffered(1 shl 16).use { os ->
            os.write(bmpHeader(bmp.width, bmp.height))
            val row = IntArray(bmp.width)
            val line = ByteArray(stride)
            for (y in bmp.height - 1 downTo 0) {
                bmp.getPixels(row, 0, bmp.width, 0, y, bmp.width, 1)
                for (x in row.indices) {
                    line[x * 3] = row[x].toByte()
                    line[x * 3 + 1] = (row[x] shr 8).toByte()
                    line[x * 3 + 2] = (row[x] shr 16).toByte()
                }
                os.write(line)
            }
        }
    }

    /** Pages at most A4-sized in points, matching each picture's shape. */
    class PdfWriter(private val out: File) : AutoCloseable {
        private val doc = PdfDocument()
        private var pages = 0

        fun add(bmp: Bitmap) {
            val k = min(842f / maxOf(bmp.width, bmp.height), 1f)
            val w = (bmp.width * k).roundToInt().coerceAtLeast(1)
            val h = (bmp.height * k).roundToInt().coerceAtLeast(1)
            val page = doc.startPage(PdfDocument.PageInfo.Builder(w, h, ++pages).create())
            page.canvas.drawBitmap(bmp, null, Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG))
            doc.finishPage(page)
        }

        override fun close() {
            try {
                if (pages > 0) FileOutputStream(out).use { doc.writeTo(it) }
            } finally {
                doc.close()
            }
        }
    }
}

/** ICONDIR + entries + PNG data. Pure, unit-tested. */
internal fun icoContainer(images: List<Pair<Int, ByteArray>>): ByteArray {
    val header = ByteBuffer.allocate(6 + 16 * images.size).order(ByteOrder.LITTLE_ENDIAN)
    header.putShort(0).putShort(1).putShort(images.size.toShort())
    var offset = header.capacity()
    images.forEach { (size, png) ->
        val b = if (size >= 256) 0 else size
        header.put(b.toByte()).put(b.toByte()).put(0).put(0).putShort(1).putShort(32).putInt(png.size).putInt(offset)
        offset += png.size
    }
    return images.fold(header.array()) { acc, (_, png) -> acc + png }
}

/** BITMAPFILEHEADER + BITMAPINFOHEADER for a bottom-up 24-bit image. Pure, unit-tested. */
internal fun bmpHeader(width: Int, height: Int): ByteArray {
    val data = (width * 3 + 3) / 4 * 4 * height
    return ByteBuffer.allocate(54).order(ByteOrder.LITTLE_ENDIAN)
        .put('B'.code.toByte()).put('M'.code.toByte()).putInt(54 + data).putInt(0).putInt(54)
        .putInt(40).putInt(width).putInt(height).putShort(1).putShort(24).putInt(0).putInt(data).putInt(2835).putInt(2835).putInt(0).putInt(0)
        .array()
}
