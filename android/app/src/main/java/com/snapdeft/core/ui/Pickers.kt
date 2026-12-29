package com.snapdeft.core.ui

import android.net.Uri
import androidx.activity.compose.ManagedActivityResultLauncher
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember

enum class MediaKind { Images, Videos, ImagesAndVideos }

/** System photo picker (no storage permission needed). */
class MediaPicker internal constructor(private val launch: () -> Unit) {
    fun pick() = launch()
}

@Composable
fun rememberMediaPicker(kind: MediaKind, multiple: Boolean, onPicked: (List<Uri>) -> Unit): MediaPicker {
    val type = when (kind) {
        MediaKind.Images -> ActivityResultContracts.PickVisualMedia.ImageOnly
        MediaKind.Videos -> ActivityResultContracts.PickVisualMedia.VideoOnly
        MediaKind.ImagesAndVideos -> ActivityResultContracts.PickVisualMedia.ImageAndVideo
    }
    return if (multiple) {
        val launcher = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(50)) { uris ->
            if (uris.isNotEmpty()) onPicked(uris)
        }
        remember(launcher, kind) { MediaPicker { launcher.launch(PickVisualMediaRequest(type)) } }
    } else {
        val launcher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            if (uri != null) onPicked(listOf(uri))
        }
        remember(launcher, kind) { MediaPicker { launcher.launch(PickVisualMediaRequest(type)) } }
    }
}

/** System document picker (SAF) for any provider, e.g. PDFs or audio files. */
class DocumentPicker internal constructor(private val launch: () -> Unit) {
    fun pick() = launch()
}

@Composable
fun rememberDocumentPicker(mimeTypes: Array<String>, multiple: Boolean, onPicked: (List<Uri>) -> Unit): DocumentPicker {
    return if (multiple) {
        val launcher: ManagedActivityResultLauncher<Array<String>, List<Uri>> =
            rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
                if (uris.isNotEmpty()) onPicked(uris)
            }
        remember(launcher) { DocumentPicker { launcher.launch(mimeTypes) } }
    } else {
        val launcher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            if (uri != null) onPicked(listOf(uri))
        }
        remember(launcher) { DocumentPicker { launcher.launch(mimeTypes) } }
    }
}
