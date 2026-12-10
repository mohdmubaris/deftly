package app.deftly.features.recorder

import android.app.Service
import android.content.Intent
import android.os.IBinder

/** Foreground service (type microphone) that owns the MediaRecorder while recording. */
class RecorderService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null
}
