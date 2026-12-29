package com.snapdeft.features.compressor

import android.content.Context
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import androidx.work.CoroutineWorker
import androidx.work.Data
import androidx.work.ForegroundInfo
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.files.FileSize
import com.snapdeft.core.nav.DeepLinks
import com.snapdeft.core.notifications.NotificationIds
import com.snapdeft.core.tools.ToolId
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Collections
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** Work ids whose results a visible Compressor screen will handle itself. */
object CompressorJobs {
    val attached: MutableSet<UUID> = Collections.synchronizedSet(mutableSetOf())
}

/**
 * Long video compression with Media3 Transformer in a foreground WorkManager job, so it keeps
 * going when the user leaves the app. Shows a progress notification (Live Update on Android 16).
 * If no screen is waiting for the result, the output is kept in Snapdeft and added to Library.
 */
@androidx.annotation.OptIn(androidx.media3.common.util.UnstableApi::class)
class VideoCompressWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

    private val notifyId = NotificationIds.COMPRESSION

    override suspend fun doWork(): Result {
        val src = inputData.getString(KEY_URI)?.let(Uri::parse) ?: return Result.failure()
        val out = File(inputData.getString(KEY_OUT) ?: return Result.failure())
        val name = inputData.getString(KEY_NAME) ?: "video"
        val videoBps = inputData.getLong(KEY_VIDEO_BPS, 2_000_000L)
        val shortSide = inputData.getInt(KEY_SHORT_SIDE, 0).takeIf { it > 0 }
        val removeAudio = inputData.getBoolean(KEY_REMOVE_AUDIO, false)
        val sourceBytes = inputData.getLong(KEY_SOURCE_BYTES, 0L)

        runCatching { setForeground(foregroundInfo(0)) }

        val transformer = withContext(Dispatchers.Main) {
            Transformer.Builder(applicationContext)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(
                    DefaultEncoderFactory.Builder(applicationContext)
                        .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(videoBps.coerceAtMost(Int.MAX_VALUE.toLong()).toInt()).build())
                        .setEnableFallback(true)
                        .build(),
                )
                .build()
        }
        val edited = EditedMediaItem.Builder(MediaItem.fromUri(src))
            .setRemoveAudio(removeAudio)
            .apply { if (shortSide != null) setEffects(Effects(emptyList(), listOf(Presentation.createForShortSide(shortSide)))) }
            .build()

        return try {
            withContext(Dispatchers.Main) {
                val poller = launch {
                    val holder = ProgressHolder()
                    while (isActive) {
                        delay(700)
                        if (transformer.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE) {
                            setProgress(workDataOf(KEY_PROGRESS to holder.progress))
                            runCatching { setForeground(foregroundInfo(holder.progress)) }
                        }
                    }
                }
                try {
                    suspendCancellableCoroutine { cont ->
                        transformer.addListener(object : Transformer.Listener {
                            override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                                if (cont.isActive) cont.resume(Unit)
                            }

                            override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
                                if (cont.isActive) cont.resumeWithException(exportException)
                            }
                        })
                        cont.invokeOnCancellation { transformer.cancel() }
                        transformer.start(edited, out.absolutePath)
                    }
                } finally {
                    poller.cancel()
                }
            }
            finish(out, name, sourceBytes)
        } catch (e: kotlinx.coroutines.CancellationException) {
            out.delete()
            throw e
        } catch (e: Throwable) {
            out.delete()
            AppGraph.notifier.finished(
                NotificationIds.FINISHED_BASE + 2,
                applicationContext.getString(R.string.compressor_notif_failed),
                name,
                DeepLinks.tool(ToolId.Compressor),
            )
            Result.failure(workDataOf(KEY_ERROR to (e.message ?: "error")))
        }
    }

    private suspend fun finish(out: File, name: String, sourceBytes: Long): Result {
        val ctx = applicationContext
        val size = out.length()
        val attached = id in CompressorJobs.attached
        var savedInLibrary = false
        if (!attached) {
            // Nobody is waiting on screen: keep the result in Snapdeft so it isn't lost.
            runCatching {
                val saved = AppGraph.files.keepInApp(out, ToolId.Compressor.id, "$name-small.mp4", "video/mp4")
                AppGraph.library.record(saved, ToolId.Compressor.id)
                savedInLibrary = true
            }
        }
        val body = ctx.getString(
            if (savedInLibrary) R.string.compressor_notif_saved_body else R.string.compressor_notif_done_body,
            FileSize.format(sourceBytes),
            FileSize.format(size),
        )
        AppGraph.notifier.cancel(notifyId)
        AppGraph.notifier.finished(
            NotificationIds.FINISHED_BASE + 1,
            ctx.getString(R.string.compressor_notif_done),
            body,
            if (savedInLibrary) "snapdeft://library" else DeepLinks.tool(ToolId.Compressor),
        )
        return Result.success(workDataOf(KEY_OUT to out.absolutePath, KEY_SIZE to size, KEY_IN_LIBRARY to savedInLibrary))
    }

    override suspend fun getForegroundInfo(): ForegroundInfo = foregroundInfo(0)

    private fun foregroundInfo(progress: Int): ForegroundInfo {
        val ctx = applicationContext
        val notification = AppGraph.notifier.progress(
            title = ctx.getString(R.string.compressor_notif_title),
            text = inputData.getString(KEY_NAME) ?: "",
            progress = progress.takeIf { it > 0 },
            deepLink = DeepLinks.tool(ToolId.Compressor),
            shortText = "$progress%",
            actions = emptyList<NotificationCompat.Action>(),
        )
        return when {
            Build.VERSION.SDK_INT >= 35 -> ForegroundInfo(notifyId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING)
            Build.VERSION.SDK_INT >= 29 -> ForegroundInfo(notifyId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
            else -> ForegroundInfo(notifyId, notification)
        }
    }

    companion object {
        const val KEY_URI = "uri"
        const val KEY_OUT = "out"
        const val KEY_NAME = "name"
        const val KEY_VIDEO_BPS = "videoBps"
        const val KEY_SHORT_SIDE = "shortSide"
        const val KEY_REMOVE_AUDIO = "removeAudio"
        const val KEY_SOURCE_BYTES = "sourceBytes"
        const val KEY_PROGRESS = "progress"
        const val KEY_SIZE = "size"
        const val KEY_ERROR = "error"
        const val KEY_IN_LIBRARY = "inLibrary"

        fun request(uri: Uri, out: File, name: String, plan: VideoPlan, removeAudio: Boolean, sourceBytes: Long) =
            OneTimeWorkRequestBuilder<VideoCompressWorker>()
                .setInputData(
                    Data.Builder()
                        .putString(KEY_URI, uri.toString())
                        .putString(KEY_OUT, out.absolutePath)
                        .putString(KEY_NAME, name)
                        .putLong(KEY_VIDEO_BPS, plan.videoBps)
                        .putInt(KEY_SHORT_SIDE, plan.maxShortSide ?: 0)
                        .putBoolean(KEY_REMOVE_AUDIO, removeAudio)
                        .putLong(KEY_SOURCE_BYTES, sourceBytes)
                        .build(),
                )
                .addTag("compress-video")
                .build()
    }
}
