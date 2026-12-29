package com.snapdeft.features.qr

import android.content.Context
import android.net.Uri
import androidx.annotation.OptIn
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import kotlinx.coroutines.tasks.await
import java.util.concurrent.Executors

/** A code found by the camera or in an image. */
data class FoundCode(val raw: String, val format: String)

object Barcodes {
    private val options = BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_ALL_FORMATS).build()
    fun client(): BarcodeScanner = BarcodeScanning.getClient(options)

    /** Every code in an image file (gallery / share target). */
    suspend fun fromImage(context: Context, uri: Uri): List<FoundCode> {
        val scanner = client()
        return try {
            scanner.process(InputImage.fromFilePath(context, uri)).await()
                .mapNotNull { b -> b.rawValue?.takeIf { it.isNotEmpty() }?.let { FoundCode(it, CodeParser.formatName(b.format)) } }
        } finally {
            scanner.close()
        }
    }
}

/**
 * Live CameraX preview with ML Kit barcode analysis. [paused] stops reporting (result sheet open);
 * [torch] toggles the flashlight.
 */
@OptIn(ExperimentalGetImage::class)
@Composable
fun BarcodeCamera(paused: Boolean, torch: Boolean, onFound: (FoundCode) -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current
    val currentOnFound by rememberUpdatedState(onFound)
    val pausedState by rememberUpdatedState(paused)
    var camera by remember { mutableStateOf<Camera?>(null) }
    val previewView = remember { PreviewView(context).apply { scaleType = PreviewView.ScaleType.FILL_CENTER } }
    val executor = remember { Executors.newSingleThreadExecutor() }
    val scanner = remember { Barcodes.client() }

    DisposableEffect(lifecycle) {
        val future = ProcessCameraProvider.getInstance(context)
        var provider: ProcessCameraProvider? = null
        future.addListener({
            val p = future.get()
            provider = p
            val preview = Preview.Builder().build().also { it.surfaceProvider = previewView.surfaceProvider }
            val analysis = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
            analysis.setAnalyzer(executor) { proxy ->
                val media = proxy.image
                if (media == null || pausedState) {
                    proxy.close()
                    return@setAnalyzer
                }
                scanner.process(InputImage.fromMediaImage(media, proxy.imageInfo.rotationDegrees))
                    .addOnSuccessListener { codes ->
                        val first = codes.firstOrNull { !it.rawValue.isNullOrEmpty() }
                        if (first != null && !pausedState) {
                            ContextCompat.getMainExecutor(context).execute {
                                currentOnFound(FoundCode(first.rawValue!!, CodeParser.formatName(first.format)))
                            }
                        }
                    }
                    .addOnCompleteListener { proxy.close() }
            }
            runCatching {
                p.unbindAll()
                camera = p.bindToLifecycle(lifecycle, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
            }
        }, ContextCompat.getMainExecutor(context))
        onDispose {
            provider?.unbindAll()
            camera = null
        }
    }
    DisposableEffect(Unit) {
        onDispose {
            scanner.close()
            executor.shutdown()
        }
    }
    LaunchedEffect(torch, camera) {
        camera?.takeIf { it.cameraInfo.hasFlashUnit() }?.cameraControl?.enableTorch(torch)
    }
    AndroidView(factory = { previewView }, modifier = modifier)
}
