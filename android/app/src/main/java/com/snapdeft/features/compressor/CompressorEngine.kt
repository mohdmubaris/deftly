package com.snapdeft.features.compressor

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import com.snapdeft.features.background.BackgroundEngine
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.cos.COSName
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.graphics.image.JPEGFactory
import com.tom_roush.pdfbox.pdmodel.graphics.image.PDImageXObject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import kotlin.coroutines.coroutineContext
import kotlin.math.max
import kotlin.math.min

data class VideoInfo(val durationMs: Long, val bitrate: Long, val width: Int, val height: Int) {
    val shortSide: Int get() = min(width, height)
}

enum class VideoPreset { High, Balanced, Small, Fit16 }

enum class ImageFormat(val mime: String, val ext: String) { Jpeg("image/jpeg", "jpg"), Webp("image/webp", "webp") }

enum class PdfLevel(val quality: Float, val maxSide: Int) { Light(0.75f, 2000), Medium(0.6f, 1500), Strong(0.45f, 1100) }

/** Plan for one video: what the encoder gets and the expected output size. */
data class VideoPlan(val videoBps: Long, val audioBps: Long, val maxShortSide: Int?, val estimatedBytes: Long)

object CompressorEngine {
    const val FIT_TARGET_MB = 16.0
    private const val FALLBACK_SOURCE_BPS = 8_000_000L

    fun probeVideo(context: Context, uri: Uri): VideoInfo? = runCatching {
        MediaMetadataRetriever().use { r ->
            r.setDataSource(context, uri)
            val duration = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
            val bitrate = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE)?.toLongOrNull() ?: FALLBACK_SOURCE_BPS
            var w = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
            var h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
            val rot = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
            if (rot == 90 || rot == 270) { val t = w; w = h; h = t }
            VideoInfo(duration, bitrate, w, h)
        }
    }.getOrNull()

    private inline fun <T> MediaMetadataRetriever.use(block: (MediaMetadataRetriever) -> T): T =
        try { block(this) } finally { runCatching { release() } }

    /**
     * Encoder settings for a preset. [resolutionCap] is the short-side cap (1080/720/480) or null.
     * Returns null for [VideoPreset.Fit16] when the video is too long to fit.
     */
    fun plan(info: VideoInfo, preset: VideoPreset, resolutionCap: Int?, removeAudio: Boolean): VideoPlan? {
        val audio = if (removeAudio) 0L else Bitrate.DEFAULT_AUDIO_BPS
        val dur = max(1L, info.durationMs)
        return when (preset) {
            VideoPreset.Fit16 -> {
                val target = (FIT_TARGET_MB * 1000 * 1000).toLong()
                val v = Bitrate.videoBitrateFor(target, dur, audio) ?: return null
                // Low bitrates look better at a lower resolution.
                val autoCap = when {
                    v < 900_000 -> 480
                    v < 2_500_000 -> 720
                    else -> 1080
                }
                val cap = minOf(resolutionCap ?: autoCap, autoCap)
                val video = min(v, info.bitrate.coerceAtLeast(Bitrate.MIN_VIDEO_BPS))
                VideoPlan(video, audio, cap.takeIf { info.shortSide == 0 || it < info.shortSide }, Bitrate.estimatedBytes(video, audio, dur))
            }
            else -> {
                val q = when (preset) {
                    VideoPreset.High -> Bitrate.Quality.High
                    VideoPreset.Balanced -> Bitrate.Quality.Balanced
                    else -> Bitrate.Quality.Small
                }
                var v = Bitrate.presetBitrate(info.bitrate.coerceAtLeast(Bitrate.MIN_VIDEO_BPS), q)
                val cap = resolutionCap?.takeIf { info.shortSide == 0 || it < info.shortSide }
                if (cap != null && info.shortSide > 0) {
                    val f = cap.toDouble() / info.shortSide
                    v = max(Bitrate.MIN_VIDEO_BPS, (v * f * f).toLong())
                }
                VideoPlan(v, audio, cap, Bitrate.estimatedBytes(v, audio, dur))
            }
        }
    }

    /** Re-encodes an image. Returns false (and writes nothing) when the result isn't smaller. */
    suspend fun compressImage(
        context: Context,
        uri: Uri,
        out: File,
        format: ImageFormat,
        quality: Int,
        maxSide: Int?,
        sourceBytes: Long,
    ): Boolean = withContext(Dispatchers.Default) {
        val bmp = BackgroundEngine.decode(context, uri, maxSide ?: 8192)
        val cf = when (format) {
            ImageFormat.Jpeg -> Bitmap.CompressFormat.JPEG
            ImageFormat.Webp -> if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else @Suppress("DEPRECATION") Bitmap.CompressFormat.WEBP
        }
        val src = if (format == ImageFormat.Jpeg && bmp.hasAlpha()) flattenOnWhite(bmp) else bmp
        FileOutputStream(out).use { src.compress(cf, quality.coerceIn(10, 100), it) }
        bmp.recycle()
        if (sourceBytes in 1..out.length()) { out.delete(); false } else true
    }

    private fun flattenOnWhite(src: Bitmap): Bitmap {
        val out = Bitmap.createBitmap(src.width, src.height, Bitmap.Config.ARGB_8888)
        val c = android.graphics.Canvas(out)
        c.drawColor(android.graphics.Color.WHITE)
        c.drawBitmap(src, 0f, 0f, null)
        return out
    }

    /**
     * Shrinks the photos inside a PDF (PdfBox-Android): downscales and re-encodes images as JPEG.
     * Skips bilevel scans, images with soft masks and tiny images. Returns false if not smaller.
     */
    suspend fun compressPdf(context: Context, uri: Uri, out: File, level: PdfLevel, sourceBytes: Long, onProgress: (Float) -> Unit = {}): Boolean =
        withContext(Dispatchers.IO) {
            PDFBoxResourceLoader.init(context.applicationContext)
            val input = context.contentResolver.openInputStream(uri) ?: throw IllegalArgumentException("Can't open PDF")
            input.use { stream ->
                PDDocument.load(stream).use { doc ->
                    val pages = doc.pages
                    val count = max(1, pages.count)
                    pages.forEachIndexed { index, page ->
                        coroutineContext.ensureActive()
                        val res = page.resources ?: return@forEachIndexed
                        for (name in res.xObjectNames.toList()) {
                            val x = runCatching { res.getXObject(name) }.getOrNull() as? PDImageXObject ?: continue
                            if (x.bitsPerComponent == 1 || x.width < 64 || x.height < 64) continue
                            if (x.cosObject.containsKey(COSName.SMASK) || x.cosObject.containsKey(COSName.MASK)) continue
                            val bmp = runCatching { x.image }.getOrNull() ?: continue
                            val scaled = BackgroundEngine.scaleDown(bmp, level.maxSide)
                            val flat = if (scaled.hasAlpha()) flattenOnWhite(scaled) else scaled
                            val replacement = runCatching { JPEGFactory.createFromImage(doc, flat, level.quality) }.getOrNull() ?: continue
                            res.put(name, replacement)
                        }
                        onProgress((index + 1f) / count)
                    }
                    FileOutputStream(out).use { doc.save(it) }
                }
            }
            if (sourceBytes in 1..out.length()) { out.delete(); false } else true
        }
}
