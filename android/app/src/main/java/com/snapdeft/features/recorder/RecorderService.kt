package com.snapdeft.features.recorder

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.MediaRecorder
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.data.RecordingEntity
import com.snapdeft.core.nav.DeepLinks
import com.snapdeft.core.notifications.NotificationIds
import com.snapdeft.core.tools.ToolId
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch
import java.io.File

data class RecordingState(val active: Boolean = false, val paused: Boolean = false, val bookmarks: List<Long> = emptyList())

/** The screen's handle on the running recording. The service owns the microphone. */
object RecorderController {
    internal val mutable = MutableStateFlow(RecordingState())
    val state: StateFlow<RecordingState> = mutable.asStateFlow()

    /** Id of a finished recording, or −1 when it failed. */
    internal val finishedChannel = Channel<Long>(Channel.BUFFERED)
    val finished = finishedChannel.receiveAsFlow()

    @Volatile internal var recorder: MediaRecorder? = null
    private var accumulated = 0L
    private var since = 0L

    fun elapsedMs(): Long = accumulated + if (since > 0) SystemClock.elapsedRealtime() - since else 0L
    fun level(): Float = runCatching { (recorder?.maxAmplitude ?: 0) / 32767f }.getOrDefault(0f).coerceIn(0f, 1f)

    internal fun clockStart(reset: Boolean) { if (reset) accumulated = 0L; since = SystemClock.elapsedRealtime() }
    internal fun clockStop() { accumulated = elapsedMs(); since = 0L }

    fun bookmark() = mutable.value.let { mutable.value = it.copy(bookmarks = it.bookmarks + elapsedMs()) }

    fun start(context: Context) =
        ContextCompat.startForegroundService(context, Intent(context, RecorderService::class.java).setAction(RecorderService.START))

    fun send(context: Context, action: String) {
        if (state.value.active) context.startService(Intent(context, RecorderService::class.java).setAction(action))
    }
}

/** Foreground service (type microphone): recording carries on with the screen off. */
class RecorderService : Service() {
    private var file: File? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            START -> begin()
            PAUSE -> pause()
            RESUME -> resume()
            STOP -> finish(keep = true)
            DISCARD -> finish(keep = false)
            else -> if (!RecorderController.state.value.active) stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun begin() {
        if (RecorderController.state.value.active) return
        val started = runCatching {
            foreground(paused = false)
            val out = File(AppGraph.files.toolDir(ToolId.Recorder.id), "recording_${System.currentTimeMillis()}.m4a")
            file = out
            val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(this) else @Suppress("DEPRECATION") MediaRecorder()
            RecorderController.recorder = r
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioEncodingBitRate(96_000)
            r.setAudioSamplingRate(44_100)
            r.setAudioChannels(1)
            r.setOutputFile(out.absolutePath)
            r.prepare()
            r.start()
        }.isSuccess
        if (started) {
            RecorderController.clockStart(reset = true)
            RecorderController.mutable.value = RecordingState(active = true)
        } else {
            release()
            file?.delete()
            RecorderController.finishedChannel.trySend(-1)
            stop()
        }
    }

    private fun pause() {
        if (runCatching { RecorderController.recorder?.pause() }.isFailure) return
        RecorderController.clockStop()
        RecorderController.mutable.value = RecorderController.state.value.copy(paused = true)
        foreground(paused = true)
    }

    private fun resume() {
        if (runCatching { RecorderController.recorder?.resume() }.isFailure) return
        RecorderController.clockStart(reset = false)
        RecorderController.mutable.value = RecorderController.state.value.copy(paused = false)
        foreground(paused = false)
    }

    private fun finish(keep: Boolean) {
        val state = RecorderController.state.value
        if (!state.active) { stop(); return }
        RecorderController.clockStop()
        val duration = RecorderController.elapsedMs()
        val ok = runCatching { RecorderController.recorder?.stop() }.isSuccess
        release()
        val out = file
        file = null
        RecorderController.mutable.value = RecordingState()
        if (keep && ok && out != null && out.length() > 0) {
            val app = applicationContext
            AppGraph.appScope.launch {
                RecorderController.finishedChannel.trySend(
                    runCatching { Recordings.add(out, duration, Recordings.defaultTitle(app), state.bookmarks) }.getOrDefault(-1),
                )
            }
        } else {
            out?.delete()
            if (keep) RecorderController.finishedChannel.trySend(-1)
        }
        stop()
    }

    private fun release() {
        runCatching { RecorderController.recorder?.release() }
        RecorderController.recorder = null
    }

    private fun stop() {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun foreground(paused: Boolean) {
        fun action(label: Int, name: String, code: Int) = NotificationCompat.Action(
            0, getString(label),
            PendingIntent.getService(this, code, Intent(this, RecorderService::class.java).setAction(name), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
        )
        val notification = AppGraph.notifier.progress(
            title = getString(if (paused) R.string.recorder_paused else R.string.recorder_recording),
            text = getString(R.string.recorder_notif_text),
            progress = if (paused) 0 else null,
            deepLink = DeepLinks.tool(ToolId.Recorder),
            chronometerBaseWallClock = if (paused) null else System.currentTimeMillis() - RecorderController.elapsedMs(),
            actions = listOf(
                if (paused) action(R.string.recorder_resume, RESUME, 1) else action(R.string.recorder_pause, PAUSE, 2),
                action(R.string.recorder_stop, STOP, 3),
            ),
        )
        ServiceCompat.startForeground(
            this, NotificationIds.RECORDING, notification,
            if (Build.VERSION.SDK_INT >= 30) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0,
        )
    }

    override fun onDestroy() {
        // The system ended the service: keep what was recorded.
        if (RecorderController.state.value.active) finish(keep = true)
        super.onDestroy()
    }

    companion object {
        const val START = "start"
        const val PAUSE = "pause"
        const val RESUME = "resume"
        const val STOP = "stop"
        const val DISCARD = "discard"
    }
}

/** Saves recordings to the database and Library. */
object Recordings {
    private val dao get() = AppGraph.library.recordingDao

    fun defaultTitle(context: Context): String = context.getString(
        R.string.recorder_default_title,
        java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.MEDIUM, java.text.DateFormat.SHORT).format(java.util.Date()),
    )

    suspend fun add(file: File, durationMs: Long, title: String, bookmarks: List<Long> = emptyList()): Long {
        val saved = com.snapdeft.core.files.SavedFile(
            uri = android.net.Uri.fromFile(file), displayName = file.name, mime = "audio/mp4", sizeBytes = file.length(),
            locationLabel = AppGraph.app.getString(R.string.location_app_storage), inAppStorage = true,
        )
        val libraryId = AppGraph.library.record(saved, ToolId.Recorder.id, title)
        return dao.insert(
            RecordingEntity(
                title = title, filePath = file.absolutePath, durationMs = durationMs, sizeBytes = file.length(),
                bookmarksJson = bookmarks.joinToString(",", "[", "]"), libraryItemId = libraryId,
            ),
        )
    }

    fun bookmarks(r: RecordingEntity): List<Long> = r.bookmarksJson.trim('[', ']').split(',').mapNotNull { it.trim().toLongOrNull() }

    suspend fun rename(r: RecordingEntity, title: String) {
        dao.get(r.id)?.let { dao.update(it.copy(title = title)) }
        r.libraryItemId?.let { AppGraph.db.library().get(it) }?.let { AppGraph.library.rename(it, title) }
    }

    suspend fun delete(r: RecordingEntity) {
        r.libraryItemId?.let { AppGraph.db.library().get(it) }?.let { AppGraph.library.delete(it) }
        dao.delete(r.id)
        File(r.filePath).delete()
    }
}
