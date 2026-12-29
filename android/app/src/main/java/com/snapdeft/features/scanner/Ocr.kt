package com.snapdeft.features.scanner

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import com.snapdeft.AppGraph
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.max

/** On-device OCR (ML Kit, Latin script) and the ✦ enhanced Arabic/English OCR (`/ai/ocr`). */
object Ocr {
    private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

    suspend fun onDevice(bitmap: Bitmap): String = recognizer.process(InputImage.fromBitmap(bitmap, 0)).await().text

    suspend fun onDevice(context: Context, image: Uri): String {
        val bmp = withContext(Dispatchers.IO) { PdfOps.decodeUpright(context, image, 2400) } ?: return ""
        return onDevice(bmp)
    }

    /** OCR of every page of a PDF on the device (for scanned PDFs without a text layer). */
    suspend fun pdfOnDevice(context: Context, file: File, onPage: (Int, Int) -> Unit = { _, _ -> }): List<String> {
        val count = PdfThumbs.pageCount(file)
        return (0 until count).map { i ->
            onPage(i + 1, count)
            val bmp = withContext(Dispatchers.IO) { PdfThumbs.render(file, i, 1600) } ?: return@map ""
            onDevice(bmp)
        }
    }

    /** ✦ Enhanced OCR: downscales to ≤ 2000 px, JPEG, `POST /ai/ocr` (1 AI credit per page). */
    suspend fun enhanced(bitmap: Bitmap): String {
        val bytes = withContext(Dispatchers.Default) {
            val scale = minOf(1f, 2000f / max(bitmap.width, bitmap.height))
            val b = if (scale < 1f) Bitmap.createScaledBitmap(bitmap, (bitmap.width * scale).toInt(), (bitmap.height * scale).toInt(), true) else bitmap
            ByteArrayOutputStream().use { out -> b.compress(Bitmap.CompressFormat.JPEG, 88, out); out.toByteArray() }
        }
        return AppGraph.api.ocr(bytes, "image/jpeg").text
    }

    suspend fun enhanced(context: Context, image: Uri): String {
        val bmp = withContext(Dispatchers.IO) { PdfOps.decodeUpright(context, image, 2000) } ?: return ""
        return enhanced(bmp)
    }
}
