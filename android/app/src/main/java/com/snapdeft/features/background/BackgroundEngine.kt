package com.snapdeft.features.background

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import androidx.exifinterface.media.ExifInterface
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.subject.SubjectSegmentation
import com.google.mlkit.vision.segmentation.subject.SubjectSegmenterOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/** What goes behind the cut-out subject. */
enum class BgKind { Transparent, Color, Gradient, Image, Blur }

/** Output canvas shape. [ratio] is width / height; null keeps the source (or subject) shape. */
enum class CanvasPreset(val ratio: Float?, val fixedSize: Int? = null) {
    Original(null), Square(1f), Portrait(4f / 5f), Story(9f / 16f), Product(1f, 2000)
}

data class BgStyle(
    val kind: BgKind = BgKind.Transparent,
    val color: Int = Color.WHITE,
    val gradient: Pair<Int, Int> = 0xFFFFE6D8.toInt() to 0xFFE5243B.toInt(),
    /** Image background (picked photo or ✦ AI background); a file in the work dir. */
    val imageFile: File? = null,
    val dropShadow: Boolean = false,
    val contactShadow: Boolean = false,
    val outline: Boolean = false,
    val cropToSubject: Boolean = false,
    val canvas: CanvasPreset = CanvasPreset.Original,
) {
    /** True when the output has transparent pixels (→ save as PNG). */
    val transparent: Boolean get() = kind == BgKind.Transparent && canvas != CanvasPreset.Product
}

/**
 * Pure bitmap work for the background remover: decode, on-device segmentation (ML Kit Subject
 * Segmentation), mask refinement and final compositing. Masks are ALPHA_8 bitmaps the same size as
 * the (downscaled) source.
 */
object BackgroundEngine {

    /** Decodes [uri] upright, downscaled so the long side is at most [maxSide]. */
    suspend fun decode(context: Context, uri: Uri, maxSide: Int): Bitmap = withContext(Dispatchers.IO) {
        val bitmap = if (Build.VERSION.SDK_INT >= 28) {
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { decoder, info, _ ->
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                val s = info.size
                val scale = min(1f, maxSide.toFloat() / max(s.width, s.height))
                if (scale < 1f) decoder.setTargetSize((s.width * scale).roundToInt().coerceAtLeast(1), (s.height * scale).roundToInt().coerceAtLeast(1))
            }
        } else {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            var sample = 1
            while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxSide) sample *= 2
            val raw = context.contentResolver.openInputStream(uri)?.use {
                BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
            } ?: throw IllegalArgumentException("Can't read image")
            val orientation = context.contentResolver.openInputStream(uri)?.use {
                ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            } ?: ExifInterface.ORIENTATION_NORMAL
            val degrees = when (orientation) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
            val rotated = if (degrees != 0f) Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postRotate(degrees) }, true) else raw
            scaleDown(rotated, maxSide)
        }
        bitmap.copyIfNeeded()
    }

    private fun Bitmap.copyIfNeeded(): Bitmap =
        if (config == Bitmap.Config.ARGB_8888 && isMutable) this else copy(Bitmap.Config.ARGB_8888, true)

    fun scaleDown(src: Bitmap, maxSide: Int): Bitmap {
        val scale = min(1f, maxSide.toFloat() / max(src.width, src.height))
        if (scale >= 1f) return src
        return Bitmap.createScaledBitmap(src, (src.width * scale).roundToInt().coerceAtLeast(1), (src.height * scale).roundToInt().coerceAtLeast(1), true)
    }

    /** On-device subject segmentation → ALPHA_8 mask. Downloads the ML Kit model on first use. */
    suspend fun segment(source: Bitmap): Bitmap {
        val segmenter = SubjectSegmentation.getClient(SubjectSegmenterOptions.Builder().enableForegroundBitmap().build())
        try {
            val result = segmenter.process(InputImage.fromBitmap(source, 0)).await()
            val fg = result.foregroundBitmap ?: throw NoSubjectException()
            val scaled = if (fg.width != source.width || fg.height != source.height) Bitmap.createScaledBitmap(fg, source.width, source.height, true) else fg
            return withContext(Dispatchers.Default) { scaled.extractAlpha().copy(Bitmap.Config.ALPHA_8, true).also { if (!hasSubject(it)) throw NoSubjectException() } }
        } finally {
            segmenter.close()
        }
    }

    /** Mask from a transparent PNG returned by the server (✦ AI mode). */
    fun maskFromCutout(cutoutPng: ByteArray, width: Int, height: Int): Bitmap {
        val cut = BitmapFactory.decodeByteArray(cutoutPng, 0, cutoutPng.size) ?: throw IllegalStateException("Bad image")
        val scaled = if (cut.width != width || cut.height != height) Bitmap.createScaledBitmap(cut, width, height, true) else cut
        val mask = scaled.extractAlpha().copy(Bitmap.Config.ALPHA_8, true)
        if (!hasSubject(mask)) throw NoSubjectException()
        return mask
    }

    private fun hasSubject(mask: Bitmap): Boolean = subjectBounds(mask) != null

    /** Tight bounds of mask pixels with alpha > 24, or null if empty. Samples every 2nd pixel. */
    fun subjectBounds(mask: Bitmap): Rect? {
        val w = mask.width
        val h = mask.height
        val row = ByteArray(w)
        val buffer = java.nio.ByteBuffer.allocate(mask.rowBytes * h)
        mask.copyPixelsToBuffer(buffer)
        val bytes = buffer.array()
        var l = w; var t = h; var r = -1; var b = -1
        var y = 0
        while (y < h) {
            System.arraycopy(bytes, y * mask.rowBytes, row, 0, w)
            var x = 0
            while (x < w) {
                if ((row[x].toInt() and 0xFF) > 24) {
                    if (x < l) l = x; if (x > r) r = x
                    if (y < t) t = y; if (y > b) b = y
                }
                x += 2
            }
            y += 2
        }
        return if (r < 0) null else Rect(l, t, min(w, r + 2), min(h, b + 2))
    }

    /** Paints a brush dab into the mask: erase clears, restore makes opaque. */
    fun brush(mask: Bitmap, x: Float, y: Float, radius: Float, erase: Boolean) {
        val canvas = Canvas(mask)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            if (erase) xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) else color = Color.WHITE
        }
        canvas.drawCircle(x, y, radius, paint)
    }

    fun brushLine(mask: Bitmap, from: android.graphics.PointF, to: android.graphics.PointF, radius: Float, erase: Boolean) {
        val dist = kotlin.math.hypot(to.x - from.x, to.y - from.y)
        val steps = max(1, (dist / (radius / 3f)).toInt())
        for (i in 0..steps) {
            val f = i / steps.toFloat()
            brush(mask, from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, radius, erase)
        }
    }

    /** The subject alone (source pixels, mask alpha), same size as the source. */
    fun cutout(source: Bitmap, mask: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val c = Canvas(out)
        c.drawBitmap(mask, 0f, 0f, Paint().apply { color = Color.BLACK })
        c.drawBitmap(source, 0f, 0f, Paint(Paint.FILTER_BITMAP_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN) })
        return out
    }

    /**
     * Composites the final image: background, shadows, sticker outline, subject, on the chosen
     * canvas. [background] is the decoded image for [BgKind.Image].
     */
    fun render(source: Bitmap, mask: Bitmap, style: BgStyle, background: Bitmap? = null, maxOutputSide: Int = 4096): Bitmap {
        val bounds = subjectBounds(mask) ?: Rect(0, 0, source.width, source.height)
        // Region of the source we keep.
        val region: Rect = if (style.cropToSubject || style.canvas != CanvasPreset.Original) {
            val pad = (max(bounds.width(), bounds.height()) * 0.06f).roundToInt()
            Rect(max(0, bounds.left - pad), max(0, bounds.top - pad), min(source.width, bounds.right + pad), min(source.height, bounds.bottom + pad))
        } else {
            Rect(0, 0, source.width, source.height)
        }
        // Output size.
        val fixed = style.canvas.fixedSize
        val ratio = style.canvas.ratio
        val (outW, outH) = when {
            fixed != null -> fixed to fixed
            ratio != null -> {
                val base = max(region.width(), region.height()).toFloat()
                if (ratio >= 1f) base.roundToInt() to (base / ratio).roundToInt() else (base * ratio).roundToInt() to base.roundToInt()
            }
            else -> region.width() to region.height()
        }
        val shrink = min(1f, maxOutputSide.toFloat() / max(outW, outH))
        val w = (outW * shrink).roundToInt().coerceAtLeast(1)
        val h = (outH * shrink).roundToInt().coerceAtLeast(1)

        // Where the region lands on the canvas (fit with margin when a canvas preset is used).
        val dst: RectF = if (style.canvas == CanvasPreset.Original) {
            RectF(0f, 0f, w.toFloat(), h.toFloat())
        } else {
            val margin = if (style.canvas == CanvasPreset.Product) 0.08f else 0.04f
            val availW = w * (1 - 2 * margin)
            val availH = h * (1 - 2 * margin)
            val s = min(availW / region.width(), availH / region.height())
            val dw = region.width() * s
            val dh = region.height() * s
            // Products sit slightly low so the contact shadow has room.
            val top = if (style.canvas == CanvasPreset.Product) (h - dh) * 0.55f else (h - dh) / 2f
            RectF((w - dw) / 2f, top, (w + dw) / 2f, top + dh)
        }
        val scale = dst.width() / region.width()
        val subjectDst = RectF(
            dst.left + (bounds.left - region.left) * scale,
            dst.top + (bounds.top - region.top) * scale,
            dst.left + (bounds.right - region.left) * scale,
            dst.top + (bounds.bottom - region.top) * scale,
        )

        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(out)
        val filter = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)

        // 1) Background.
        val kind = if (style.canvas == CanvasPreset.Product && style.kind == BgKind.Transparent) BgKind.Color else style.kind
        val bgColor = if (style.canvas == CanvasPreset.Product && style.kind == BgKind.Transparent) Color.WHITE else style.color
        when (kind) {
            BgKind.Transparent -> Unit
            BgKind.Color -> c.drawColor(bgColor)
            BgKind.Gradient -> c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply {
                shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), style.gradient.first, style.gradient.second, Shader.TileMode.CLAMP)
            })
            BgKind.Image -> if (background != null) drawCenterCrop(c, background, w, h, filter) else c.drawColor(Color.WHITE)
            BgKind.Blur -> {
                val small = Bitmap.createScaledBitmap(source, max(1, source.width / 24), max(1, source.height / 24), true)
                val blurred = Bitmap.createScaledBitmap(small, max(1, source.width / 6), max(1, source.height / 6), true)
                val srcRect = Rect(
                    region.left / 6, region.top / 6,
                    max(region.left / 6 + 1, region.right / 6), max(region.top / 6 + 1, region.bottom / 6),
                )
                if (style.canvas != CanvasPreset.Original) {
                    // Fill the letterbox with the same blur, stretched.
                    c.drawBitmap(blurred, null, RectF(0f, 0f, w.toFloat(), h.toFloat()), filter)
                }
                c.drawBitmap(blurred, srcRect, dst, filter)
            }
        }

        val regionMatrix = Matrix().apply {
            postTranslate(-region.left.toFloat(), -region.top.toFloat())
            postScale(scale, scale)
            postTranslate(dst.left, dst.top)
        }

        // 2) Contact shadow: soft ellipse under the subject's base.
        if (style.contactShadow) {
            val cx = subjectDst.centerX()
            val cy = subjectDst.bottom
            val rx = subjectDst.width() * 0.42f
            val ry = max(6f, subjectDst.height() * 0.045f)
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                shader = RadialGradient(0f, 0f, 1f, intArrayOf(0x66000000, 0x00000000), null, Shader.TileMode.CLAMP)
            }
            c.save()
            c.translate(cx, cy)
            c.scale(rx, ry)
            c.drawCircle(0f, 0f, 1f, p)
            c.restore()
        }

        // 3) Drop shadow: the silhouette, blurred and offset.
        if (style.dropShadow) {
            val blur = max(4f, subjectDst.height() * 0.025f)
            val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
                color = 0x55000000
                maskFilter = BlurMaskFilter(blur, BlurMaskFilter.Blur.NORMAL)
            }
            c.save()
            c.translate(blur * 0.6f, blur * 1.2f)
            c.concat(regionMatrix)
            c.drawBitmap(mask, 0f, 0f, p)
            c.restore()
        }

        // 4) Sticker outline: the silhouette stamped around in a ring.
        if (style.outline) {
            val width = max(3f, max(subjectDst.width(), subjectDst.height()) * 0.018f) / scale
            val p = Paint(Paint.FILTER_BITMAP_FLAG).apply { color = Color.WHITE }
            val steps = 16
            for (i in 0 until steps) {
                val a = (2 * Math.PI * i / steps)
                c.save()
                c.concat(regionMatrix)
                c.translate((cos(a) * width).toFloat(), (sin(a) * width).toFloat())
                c.drawBitmap(mask, 0f, 0f, p)
                c.restore()
            }
        }

        // 5) The subject.
        val cut = cutout(source, mask)
        c.save()
        c.concat(regionMatrix)
        c.drawBitmap(cut, 0f, 0f, filter)
        c.restore()
        cut.recycle()
        return out
    }

    private fun drawCenterCrop(c: Canvas, bmp: Bitmap, w: Int, h: Int, paint: Paint) {
        val s = max(w.toFloat() / bmp.width, h.toFloat() / bmp.height)
        val sw = w / s
        val sh = h / s
        val left = (bmp.width - sw) / 2f
        val top = (bmp.height - sh) / 2f
        c.drawBitmap(bmp, Rect(left.roundToInt(), top.roundToInt(), (left + sw).roundToInt(), (top + sh).roundToInt()), RectF(0f, 0f, w.toFloat(), h.toFloat()), paint)
    }

    /** Writes [bitmap] as PNG (transparent) or JPEG (quality 92). */
    suspend fun write(bitmap: Bitmap, file: File, png: Boolean) = withContext(Dispatchers.IO) {
        FileOutputStream(file).use { bitmap.compress(if (png) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG, if (png) 100 else 92, it) }
    }

    fun jpegBytes(bitmap: Bitmap, quality: Int = 90): ByteArray =
        java.io.ByteArrayOutputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, quality, it); it.toByteArray() }
}

class NoSubjectException : Exception("No subject found")
