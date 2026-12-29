package com.snapdeft.features.scanner

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import androidx.exifinterface.media.ExifInterface
import com.snapdeft.core.network.FormField
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.multipdf.PDFMergerUtility
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.pdmodel.PDPage
import com.tom_roush.pdfbox.pdmodel.PDPageContentStream
import com.tom_roush.pdfbox.pdmodel.common.PDRectangle
import com.tom_roush.pdfbox.pdmodel.graphics.image.JPEGFactory
import com.tom_roush.pdfbox.pdmodel.graphics.image.LosslessFactory
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDCheckBox
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDChoice
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDRadioButton
import com.tom_roush.pdfbox.pdmodel.interactive.form.PDTextField
import com.tom_roush.pdfbox.rendering.PDFRenderer
import com.tom_roush.pdfbox.text.PDFTextStripper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import java.io.File
import kotlin.math.max
import kotlin.math.min

/** A page in an edited PDF: which original page, and its extra rotation (0/90/180/270). */
data class PageRef(val index: Int, val rotation: Int = 0)

/** All PDF work (PdfBox-Android, Apache-2.0) on the IO dispatcher. Files in, files out. */
object PdfOps {
    @Volatile private var ready = false

    private fun init(context: Context) {
        if (!ready) {
            PDFBoxResourceLoader.init(context.applicationContext)
            ready = true
        }
    }

    suspend fun pageCount(context: Context, file: File): Int = io(context) {
        PDDocument.load(file).use { it.numberOfPages }
    }

    /** Images (any decodable format, EXIF-rotated) → one A4 PDF, each image fitted and centred. */
    suspend fun imagesToPdf(context: Context, images: List<Uri>, out: File, quality: Float = 0.85f): File = io(context) {
        PDDocument().use { doc ->
            images.forEach { uri ->
                val bmp = decodeUpright(context, uri, 2480) ?: return@forEach
                val img = JPEGFactory.createFromImage(doc, bmp, quality)
                val page = PDPage(PDRectangle.A4)
                doc.addPage(page)
                val pw = page.mediaBox.width
                val ph = page.mediaBox.height
                val margin = 18f
                val scale = min((pw - margin * 2) / bmp.width, (ph - margin * 2) / bmp.height)
                val w = bmp.width * scale
                val h = bmp.height * scale
                PDPageContentStream(doc, page).use { it.drawImage(img, (pw - w) / 2f, (ph - h) / 2f, w, h) }
                bmp.recycle()
            }
            doc.save(out)
        }
        out
    }

    suspend fun merge(context: Context, files: List<File>, out: File): File = io(context) {
        val merger = PDFMergerUtility()
        files.forEach { merger.addSource(it) }
        merger.destinationFileName = out.absolutePath
        merger.mergeDocuments(null)
        out
    }

    /** Rebuilds a PDF with pages in [order] (omitted pages are deleted) and extra rotations. */
    suspend fun rebuild(context: Context, file: File, order: List<PageRef>, out: File): File = io(context) {
        PDDocument.load(file).use { src ->
            PDDocument().use { dst ->
                order.forEach { ref ->
                    val page = dst.importPage(src.getPage(ref.index))
                    page.rotation = ((page.rotation + ref.rotation) % 360 + 360) % 360
                }
                dst.save(out)
            }
        }
        out
    }

    /** Re-encodes every page as a JPEG at [dpi] / [quality]. Text becomes image (like "print to PDF"). */
    suspend fun compress(context: Context, file: File, out: File, dpi: Float = 110f, quality: Float = 0.6f): File = io(context) {
        PDDocument.load(file).use { src ->
            val renderer = PDFRenderer(src)
            PDDocument().use { dst ->
                for (i in 0 until src.numberOfPages) {
                    val srcPage = src.getPage(i)
                    val box = srcPage.mediaBox
                    val bmp = renderer.renderImageWithDPI(i, dpi)
                    val img = JPEGFactory.createFromImage(dst, bmp, quality)
                    val page = PDPage(PDRectangle(box.width, box.height))
                    page.rotation = srcPage.rotation
                    dst.addPage(page)
                    PDPageContentStream(dst, page).use { it.drawImage(img, 0f, 0f, box.width, box.height) }
                    bmp.recycle()
                }
                dst.save(out)
            }
        }
        out
    }

    /**
     * Stamps a transparent signature bitmap on [pageIndex]. [x], [y], [width] are fractions of the
     * page measured from the top-left corner.
     */
    suspend fun stamp(context: Context, file: File, pageIndex: Int, signature: Bitmap, x: Float, y: Float, width: Float, out: File): File = io(context) {
        PDDocument.load(file).use { doc ->
            val page = doc.getPage(pageIndex)
            val box = page.mediaBox
            val img = LosslessFactory.createFromImage(doc, signature)
            val w = box.width * width
            val h = w * signature.height / signature.width
            val px = box.lowerLeftX + box.width * x
            val py = box.lowerLeftY + box.height * (1f - y) - h
            PDPageContentStream(doc, page, PDPageContentStream.AppendMode.APPEND, true, true).use { it.drawImage(img, px, py, w, h) }
            doc.save(out)
        }
        out
    }

    /** Text of each page (for chat with `[Page N]` markers, OCR fallback and search). */
    suspend fun pageTexts(context: Context, file: File): List<String> = io(context) {
        PDDocument.load(file).use { doc ->
            val stripper = PDFTextStripper().apply { sortByPosition = true }
            (1..doc.numberOfPages).map { p ->
                stripper.startPage = p
                stripper.endPage = p
                runCatching { stripper.getText(doc) }.getOrDefault("")
            }
        }
    }

    /** Renders one page with PdfBox (used for OCR / compress previews). */
    suspend fun renderPage(context: Context, file: File, index: Int, dpi: Float = 200f): Bitmap = io(context) {
        PDDocument.load(file).use { PDFRenderer(it).renderImageWithDPI(index, dpi) }
    }

    // ---- Forms ---------------------------------------------------------------------------

    suspend fun formFields(context: Context, file: File): List<FormField> = io(context) {
        PDDocument.load(file).use { doc ->
            val form = doc.documentCatalog.acroForm ?: return@use emptyList()
            form.fieldTree.mapNotNull { f ->
                if (f.isReadOnly) return@mapNotNull null
                val name = f.fullyQualifiedName ?: return@mapNotNull null
                val label = f.alternateFieldName?.takeIf { it.isNotBlank() }
                when (f) {
                    is PDCheckBox -> FormField(name, label, "checkbox")
                    is PDRadioButton -> FormField(name, label, "radio")
                    is PDChoice -> FormField(name, label, "dropdown", f.options)
                    is PDTextField -> FormField(name, label, "text")
                    else -> null
                }
            }.take(200)
        }
    }

    /** Applies `/ai/form-fill` values; returns how many fields were set. */
    suspend fun fillForm(context: Context, file: File, values: Map<String, JsonElement>, out: File): Int = io(context) {
        var filled = 0
        PDDocument.load(file).use { doc ->
            val form = doc.documentCatalog.acroForm ?: return@use
            form.setNeedAppearances(true)
            form.fieldTree.forEach { f ->
                val v = values[f.fullyQualifiedName] as? JsonPrimitive ?: return@forEach
                runCatching {
                    when (f) {
                        is PDCheckBox -> {
                            val on = v.booleanOrNull ?: (v.contentOrNull?.lowercase() in setOf("yes", "true", "on", "1"))
                            if (on) f.check() else f.unCheck()
                        }
                        else -> f.setValue(v.contentOrNull ?: return@forEach)
                    }
                    filled++
                }
            }
            runCatching { form.refreshAppearances() }
            doc.save(out)
        }
        filled
    }

    // ---- Helpers -------------------------------------------------------------------------

    private suspend fun <T> io(context: Context, block: () -> T): T = withContext(Dispatchers.IO) {
        init(context)
        block()
    }

    /** Decodes an image downsampled so its long edge is ≤ [maxEdge], applying EXIF orientation. */
    fun decodeUpright(context: Context, uri: Uri, maxEdge: Int): Bitmap? {
        val cr = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) } ?: return null
        var sample = 1
        while (max(bounds.outWidth, bounds.outHeight) / (sample * 2) >= maxEdge) sample *= 2
        val bmp = cr.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        val rotation = runCatching {
            cr.openInputStream(uri)?.use { ExifInterface(it).rotationDegrees } ?: 0
        }.getOrDefault(0)
        val scale = min(1f, maxEdge.toFloat() / max(bmp.width, bmp.height))
        if (rotation == 0 && scale >= 1f) return bmp
        val m = android.graphics.Matrix().apply { postScale(scale, scale); postRotate(rotation.toFloat()) }
        return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true).also { if (it !== bmp) bmp.recycle() }
    }
}

/** Fast thumbnails with the platform PdfRenderer (no PdfBox start-up cost). */
object PdfThumbs {
    fun render(file: File, index: Int, widthPx: Int): Bitmap? = runCatching {
        ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
            PdfRenderer(fd).use { r ->
                if (index !in 0 until r.pageCount) return null
                r.openPage(index).use { page ->
                    val h = (widthPx.toFloat() * page.height / page.width).toInt().coerceAtLeast(1)
                    val bmp = Bitmap.createBitmap(widthPx, h, Bitmap.Config.ARGB_8888)
                    bmp.eraseColor(android.graphics.Color.WHITE)
                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                    bmp
                }
            }
        }
    }.getOrNull()

    fun pageCount(file: File): Int = runCatching {
        ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd -> PdfRenderer(fd).use { it.pageCount } }
    }.getOrDefault(0)
}
