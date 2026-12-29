package com.snapdeft.features.pdfeditor

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.LruCache
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.graphics.image.LosslessFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.util.zip.ZipInputStream
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Renders pages of one PDF file with [PdfRenderer] (not thread-safe, so access is serialised). */
class PageRenderer(file: File) : AutoCloseable {
    private val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    private val renderer = PdfRenderer(fd)
    private val lock = Mutex()

    val pageCount: Int get() = renderer.pageCount

    /** Displayed aspect (width / height) of a page, with its /Rotate applied. */
    suspend fun aspect(index: Int): Float = lock.withLock {
        withContext(Dispatchers.IO) {
            renderer.openPage(index).use { p -> p.width.toFloat() / p.height.coerceAtLeast(1) }
        }
    }

    suspend fun render(index: Int, widthPx: Int): Bitmap = lock.withLock {
        withContext(Dispatchers.IO) {
            renderer.openPage(index).use { page ->
                val w = widthPx.coerceIn(32, 2400)
                val h = (w.toFloat() * page.height / page.width.coerceAtLeast(1)).roundToInt().coerceIn(32, 3400)
                val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                bmp.eraseColor(Color.WHITE)
                page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                bmp
            }
        }
    }

    override fun close() {
        runCatching { renderer.close() }
        runCatching { fd.close() }
    }
}

/** A small bitmap cache shared by thumbnails and the page view. */
class PageCache(maxBytes: Int = 48 * 1024 * 1024) {
    private val cache = object : LruCache<String, Bitmap>(maxBytes) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
    }

    fun get(key: String): Bitmap? = cache.get(key)
    fun put(key: String, bmp: Bitmap) { cache.put(key, bmp) }
    fun clear() = cache.evictAll()
}

/** Draws annotations onto an Android canvas of [w]×[h] px. Shared by the editor and Save. */
object OverlayPainter {
    private val signatureCache = LruCache<String, Bitmap>(8)

    fun signatureBitmap(file: File): Bitmap? =
        signatureCache.get(file.path) ?: BitmapFactory.decodeFile(file.path)?.also { signatureCache.put(file.path, it) }

    fun draw(canvas: Canvas, w: Float, h: Float, annotations: List<Annotation>, skipId: Long? = null) {
        annotations.forEach { a ->
            if (a.id == skipId) return@forEach
            when (a) {
                is Annotation.Ink -> drawInk(canvas, w, h, a)
                is Annotation.Signature -> {
                    val bmp = signatureBitmap(a.file) ?: return@forEach
                    val sw = a.w * w
                    val sh = sw / a.aspect
                    val left = a.cx * w - sw / 2
                    val top = a.cy * h - sh / 2
                    canvas.drawBitmap(bmp, null, RectF(left, top, left + sw, top + sh), Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG))
                }
                is Annotation.Text -> {
                    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                        color = a.color
                        textSize = a.size * w
                    }
                    a.text.lines().forEachIndexed { i, line ->
                        canvas.drawText(line, a.x * w, a.y * h + paint.textSize * (0.95f + i * 1.25f), paint)
                    }
                }
            }
        }
    }

    fun drawInk(canvas: Canvas, w: Float, h: Float, a: Annotation.Ink) {
        if (a.points.isEmpty()) return
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
            strokeWidth = max(1f, a.width * w)
            color = a.color
            if (a.highlighter) alpha = 90
        }
        val path = Path()
        a.points.forEachIndexed { i, p ->
            if (i == 0) path.moveTo(p.x * w, p.y * h) else path.lineTo(p.x * w, p.y * h)
        }
        if (a.points.size == 1) path.lineTo(a.points[0].x * w + 0.1f, a.points[0].y * h)
        canvas.drawPath(path, paint)
    }
}

/** Writes the edited document with PdfBox: reorder, rotate, delete, merge and flatten annotations. */
object PdfWriter {
    private const val OVERLAY_SCALE = 2f
    private const val OVERLAY_MAX_PX = 2400f

    suspend fun write(context: Context, sources: List<PdfSource>, pages: List<PageRef>, out: File) = withContext(Dispatchers.IO) {
        if (!PDFBoxResourceLoader.isReady()) PDFBoxResourceLoader.init(context.applicationContext)
        val docs = sources.map { PDDocument.load(it.file) }
        val result = PDDocument()
        try {
            pages.forEach { ref ->
                val src = docs[ref.source].getPage(ref.pageIndex)
                // Resolve inherited attributes before the page leaves its page tree.
                src.resources = src.resources
                src.mediaBox = src.mediaBox
                src.cropBox = src.cropBox
                val r0 = ((src.rotation % 360) + 360) % 360
                src.rotation = r0
                val page = result.importPage(src)
                if (ref.annotations.isNotEmpty()) {
                    val crop = page.cropBox
                    val quarter = r0 == 90 || r0 == 270
                    val dw = if (quarter) crop.height else crop.width
                    val dh = if (quarter) crop.width else crop.height
                    val scale = min(OVERLAY_SCALE, OVERLAY_MAX_PX / max(dw, dh))
                    val bw = (dw * scale).roundToInt().coerceAtLeast(1)
                    val bh = (dh * scale).roundToInt().coerceAtLeast(1)
                    var overlay = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
                    OverlayPainter.draw(Canvas(overlay), bw.toFloat(), bh.toFloat(), ref.annotations)
                    if (r0 != 0) {
                        // Back into unrotated page space.
                        val rotated = Bitmap.createBitmap(overlay, 0, 0, bw, bh, Matrix().apply { postRotate(-r0.toFloat()) }, true)
                        overlay.recycle()
                        overlay = rotated
                    }
                    val image = LosslessFactory.createFromImage(result, overlay)
                    PDPageContentStream(result, page, PDPageContentStream.AppendMode.APPEND, true, true).use { cs ->
                        cs.drawImage(image, crop.lowerLeftX, crop.lowerLeftY, crop.width, crop.height)
                    }
                    overlay.recycle()
                }
                page.rotation = (r0 + ref.rotation) % 360
            }
            result.save(out)
        } finally {
            runCatching { result.close() }
            docs.forEach { runCatching { it.close() } }
        }
        out
    }
}

/** Turns images into a PDF (one page per image, page shaped like the image). */
object ImagesToPdf {
    private const val LONG_EDGE_PT = 842f
    private const val MAX_PX = 2000

    suspend fun build(context: Context, images: List<File>, out: File): File = withContext(Dispatchers.IO) {
        val doc = PdfDocument()
        try {
            images.forEachIndexed { i, f ->
                val bmp = decodeScaled(f) ?: return@forEachIndexed
                val s = LONG_EDGE_PT / max(bmp.width, bmp.height)
                val pw = (bmp.width * s).roundToInt()
                val ph = (bmp.height * s).roundToInt()
                val page = doc.startPage(PdfDocument.PageInfo.Builder(pw, ph, i + 1).create())
                page.canvas.drawBitmap(bmp, null, RectF(0f, 0f, pw.toFloat(), ph.toFloat()), Paint(Paint.FILTER_BITMAP_FLAG))
                doc.finishPage(page)
                bmp.recycle()
            }
            out.outputStream().use { doc.writeTo(it) }
        } finally {
            doc.close()
        }
        out
    }

    private fun decodeScaled(f: File): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(f.path, bounds)
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= MAX_PX) sample *= 2
        val raw = BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return null
        val orientation = runCatching {
            androidx.exifinterface.media.ExifInterface(f.path).rotationDegrees
        }.getOrDefault(0)
        return if (orientation == 0) raw else Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, Matrix().apply { postRotate(orientation.toFloat()) }, true)
    }
}

/** View-only .docx: extracts paragraph text from word/document.xml. */
object DocxText {
    fun extract(file: File): List<String> {
        ZipInputStream(file.inputStream().buffered()).use { zip ->
            while (true) {
                val entry = zip.nextEntry ?: break
                if (entry.name == "word/document.xml") {
                    val xml = zip.readBytes().toString(Charsets.UTF_8)
                    return paragraphs(xml)
                }
            }
        }
        return emptyList()
    }

    private val run = Regex("""<w:t(?:\s[^>]*)?>([^<]*)</w:t>|<w:tab/>|<w:br/>""")

    fun paragraphs(xml: String): List<String> = xml.split("</w:p>").map { p ->
        buildString {
            run.findAll(p).forEach { m ->
                when {
                    m.value == "<w:tab/>" -> append('\t')
                    m.value == "<w:br/>" -> append('\n')
                    else -> append(unescape(m.groupValues[1]))
                }
            }
        }
    }.filter { it.isNotBlank() }

    private fun unescape(s: String) = s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"")
        .replace("&apos;", "'").replace("&amp;", "&")
}

/** Signatures drawn once and reused, stored privately in filesDir/signatures. */
object SignatureStore {
    fun dir(context: Context): File = File(context.filesDir, "signatures").apply { mkdirs() }

    fun list(context: Context): List<File> =
        dir(context).listFiles { f -> f.extension == "png" }?.sortedByDescending { it.lastModified() }.orEmpty()

    /** Renders strokes (normalised to [w]×[h]) to a trimmed transparent PNG. */
    suspend fun save(context: Context, strokes: List<List<Pt>>, w: Float, h: Float, color: Int): File? = withContext(Dispatchers.IO) {
        val all = strokes.flatten()
        if (all.isEmpty()) return@withContext null
        val scale = 1200f / w
        val stroke = 0.012f
        val pad = stroke * 1.5f
        val minX = (all.minOf { it.x } - pad).coerceAtLeast(0f)
        val maxX = (all.maxOf { it.x } + pad).coerceAtMost(1f)
        val minY = (all.minOf { it.y } - pad * w / h).coerceAtLeast(0f)
        val maxY = (all.maxOf { it.y } + pad * w / h).coerceAtMost(1f)
        val bw = ((maxX - minX) * w * scale).roundToInt().coerceAtLeast(8)
        val bh = ((maxY - minY) * h * scale).roundToInt().coerceAtLeast(8)
        val bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val fullW = w * scale
        val fullH = h * scale
        canvas.translate(-minX * fullW, -minY * fullH)
        strokes.forEach { s ->
            OverlayPainter.drawInk(canvas, fullW, fullH, Annotation.Ink(0, s, color, stroke))
        }
        val out = File(dir(context), "sig_${System.currentTimeMillis()}.png")
        out.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        bmp.recycle()
        out
    }

    fun aspect(file: File): Float {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.path, o)
        return if (o.outHeight > 0) o.outWidth.toFloat() / o.outHeight else 3f
    }
}
