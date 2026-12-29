package com.snapdeft.core.notifications

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import com.snapdeft.MainActivity
import com.snapdeft.R

object NotificationChannels {
    /** Remote pushes (FCM). */
    const val ANNOUNCEMENTS = "announcements"
    /** Local progress + "task finished" notifications. */
    const val TASKS = "tasks"
}

object NotificationIds {
    const val RECORDING = 1001
    const val COMPRESSION = 1002
    const val TRANSCRIPTION = 1003
    const val EXPORT = 1004
    const val FINISHED_BASE = 2000
    const val PUSH_BASE = 5000
}

/**
 * Builds Snapdeft's local notifications. On Android 16 (API 36) progress uses
 * `Notification.ProgressStyle` and requests promotion to a **Live Update**; older versions get a
 * standard progress notification.
 */
class TaskNotifier(private val context: Context) {

    private val manager = NotificationManagerCompat.from(context)

    fun ensureChannels() {
        val nm = context.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(
            NotificationChannel(
                NotificationChannels.ANNOUNCEMENTS,
                context.getString(R.string.channel_announcements),
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply { description = context.getString(R.string.channel_announcements_desc) },
        )
        nm.createNotificationChannel(
            NotificationChannel(
                NotificationChannels.TASKS,
                context.getString(R.string.channel_tasks),
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = context.getString(R.string.channel_tasks_desc)
                setShowBadge(false)
            },
        )
    }

    fun canPost(): Boolean =
        (Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED) && manager.areNotificationsEnabled()

    /** Tap → open Snapdeft at [deepLink] (e.g. `snapdeft://tool/compressor`). */
    fun openIntent(deepLink: String?, requestCode: Int = 0): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            if (deepLink != null) data = deepLink.toUri()
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        return PendingIntent.getActivity(
            context, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /**
     * An ongoing progress notification.
     * @param progress 0..100, or null for indeterminate.
     * @param chronometerBase when set (elapsedRealtime-based wall clock, ms), shows a running timer.
     */
    fun progress(
        title: String,
        text: String,
        progress: Int?,
        deepLink: String?,
        shortText: String? = null,
        chronometerBaseWallClock: Long? = null,
        actions: List<NotificationCompat.Action> = emptyList(),
        accentColor: Int = ContextCompat.getColor(context, R.color.snapdeft_red),
    ): Notification {
        val builder = NotificationCompat.Builder(context, NotificationChannels.TASKS)
            .setSmallIcon(R.drawable.ic_stat_snapdeft)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openIntent(deepLink))
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        if (chronometerBaseWallClock != null) {
            builder.setUsesChronometer(true).setWhen(chronometerBaseWallClock).setShowWhen(true)
        }
        actions.forEach(builder::addAction)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.BAKLAVA) {
            val style = NotificationCompat.ProgressStyle()
                .setStyledByProgress(true)
                .setProgressSegments(listOf(NotificationCompat.ProgressStyle.Segment(100).setColor(accentColor)))
            if (progress == null) style.setProgressIndeterminate(true) else style.setProgress(progress.coerceIn(0, 100))
            builder.setStyle(style)
                .setRequestPromotedOngoing(true)
            shortText?.let(builder::setShortCriticalText)
        } else {
            builder.setColor(accentColor)
            if (progress == null) builder.setProgress(0, 0, true) else builder.setProgress(100, progress.coerceIn(0, 100), false)
        }
        return builder.build()
    }

    /** One-shot "task finished" alert (respects the user's Settings › Notifications toggle). */
    @SuppressLint("MissingPermission")
    fun finished(id: Int, title: String, text: String, deepLink: String?) {
        if (!canPost()) return
        val n = NotificationCompat.Builder(context, NotificationChannels.TASKS)
            .setSmallIcon(R.drawable.ic_stat_snapdeft)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setColor(ContextCompat.getColor(context, R.color.snapdeft_red))
            .setContentIntent(openIntent(deepLink, id))
            .build()
        manager.notify(id, n)
    }

    @SuppressLint("MissingPermission")
    fun notify(id: Int, notification: Notification) {
        if (canPost()) manager.notify(id, notification)
    }

    fun cancel(id: Int) = manager.cancel(id)
}
