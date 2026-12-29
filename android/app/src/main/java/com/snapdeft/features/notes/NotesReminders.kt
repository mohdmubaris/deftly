package com.snapdeft.features.notes

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.core.net.toUri
import com.snapdeft.AppGraph
import com.snapdeft.MainActivity
import com.snapdeft.R
import com.snapdeft.core.nav.DeepLinks
import com.snapdeft.core.tools.ToolId
import kotlinx.coroutines.launch
import java.util.Calendar

// ---------------------------------------------------------------- Dates

object DueDates {
    fun startOfDay(t: Long = System.currentTimeMillis()): Long = Calendar.getInstance().apply {
        timeInMillis = t; set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    fun endOfToday(): Long = startOfDay() + 24L * 60 * 60 * 1000

    /** Reminder time: the due time, or 9:00 on the due day when only a date is set. */
    fun reminderAt(todo: TodoEntity): Long? {
        val due = todo.dueAt ?: return null
        return if (todo.hasTime) due else startOfDay(due) + 9L * 60 * 60 * 1000
    }

    /** Parses the AI's ISO date / date-time (with or without offset) in the device timezone. */
    fun parseIso(text: String?): Pair<Long, Boolean>? {
        if (text.isNullOrBlank()) return null
        val t = text.trim()
        return runCatching { java.time.OffsetDateTime.parse(t).toInstant().toEpochMilli() to true }.getOrNull()
            ?: runCatching { java.time.LocalDateTime.parse(t).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli() to true }.getOrNull()
            ?: runCatching { java.time.LocalDate.parse(t.take(10)).atStartOfDay(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli() to false }.getOrNull()
    }
}

// ---------------------------------------------------------------- Settings

/** Tool-local settings (SharedPreferences; nothing leaves the device). */
class NotesPrefs(context: Context) {
    private val p = context.applicationContext.getSharedPreferences("notes_prefs", Context.MODE_PRIVATE)

    var dailyEnabled: Boolean
        get() = p.getBoolean("daily_enabled", false)
        set(v) = p.edit { putBoolean("daily_enabled", v) }
    var dailyHour: Int
        get() = p.getInt("daily_hour", 8)
        set(v) = p.edit { putInt("daily_hour", v) }
    var dailyMinute: Int
        get() = p.getInt("daily_minute", 30)
        set(v) = p.edit { putInt("daily_minute", v) }

    /** Bit i set = Calendar day (i+1) enabled (Sunday = bit 0). Default: every day. */
    var weekdays: Int
        get() = p.getInt("daily_weekdays", 0b1111111)
        set(v) = p.edit { putInt("daily_weekdays", v) }

    /** "default", "bundled_1".."bundled_6" or "system". */
    var toneKey: String
        get() = p.getString("tone_key", "bundled_1") ?: "bundled_1"
        set(v) = p.edit { putString("tone_key", v) }
    var systemToneUri: String?
        get() = p.getString("tone_uri", null)
        set(v) = p.edit { putString("tone_uri", v) }
    var systemToneTitle: String?
        get() = p.getString("tone_title", null)
        set(v) = p.edit { putString("tone_title", v) }
}

// ---------------------------------------------------------------- Reminders

object NotesReminders {
    private const val CHANNEL_PREFIX = "notes_reminders_"
    const val ACTION_REMIND = "com.snapdeft.notes.REMIND"
    const val ACTION_DONE = "com.snapdeft.notes.DONE"
    const val ACTION_DAILY = "com.snapdeft.notes.DAILY"
    const val EXTRA_ID = "todo_id"
    private const val DAILY_REQUEST = 7_000_001

    val bundledTones = listOf(R.raw.notes_tone_1, R.raw.notes_tone_2, R.raw.notes_tone_3, R.raw.notes_tone_4, R.raw.notes_tone_5, R.raw.notes_tone_6)

    fun toneUri(context: Context, prefs: NotesPrefs = NotesPrefs(context)): Uri? = when {
        prefs.toneKey.startsWith("bundled_") -> {
            val i = prefs.toneKey.removePrefix("bundled_").toIntOrNull()?.minus(1) ?: 0
            "${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/${bundledTones.getOrElse(i) { bundledTones[0] }}".toUri()
        }
        prefs.toneKey == "system" -> prefs.systemToneUri?.toUri()
        else -> RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    }

    /**
     * Channel sound is fixed once a channel exists (Android 8+), so each tone gets its own channel
     * and stale ones are deleted. Returns the channel id to post on.
     */
    fun ensureChannel(context: Context): String {
        val prefs = NotesPrefs(context)
        val key = when (prefs.toneKey) {
            "system" -> "system_" + (prefs.systemToneUri?.hashCode()?.toUInt()?.toString(16) ?: "none")
            else -> prefs.toneKey
        }
        val id = CHANNEL_PREFIX + key
        val nm = context.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(id) == null) {
            val channel = NotificationChannel(id, context.getString(R.string.notes_channel_name), NotificationManager.IMPORTANCE_HIGH).apply {
                description = context.getString(R.string.notes_channel_desc)
                setSound(
                    toneUri(context, prefs),
                    AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
                )
                enableVibration(true)
            }
            nm.createNotificationChannel(channel)
        }
        nm.notificationChannels.filter { it.id.startsWith(CHANNEL_PREFIX) && it.id != id }.forEach { nm.deleteNotificationChannel(it.id) }
        return id
    }

    fun canExact(context: Context): Boolean =
        Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    /** Settings screen where the user can allow exact alarms (API 31+). */
    fun exactAlarmSettingsIntent(context: Context): Intent? =
        if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, "package:${context.packageName}".toUri()) else null

    internal fun setAlarm(context: Context, at: Long, pi: PendingIntent) {
        val am = context.getSystemService(AlarmManager::class.java)
        if (canExact(context)) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
                return
            } catch (_: SecurityException) {
                // Permission revoked between the check and the call: fall back to inexact.
            }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
    }

    private fun todoIntent(context: Context, id: Long, action: String): PendingIntent = PendingIntent.getBroadcast(
        context,
        (id % Int.MAX_VALUE).toInt() * 2 + if (action == ACTION_DONE) 1 else 0,
        Intent(context, NotesReminderReceiver::class.java).setAction(action).putExtra(EXTRA_ID, id),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    fun schedule(context: Context, todo: TodoEntity) {
        val at = DueDates.reminderAt(todo)
        if (todo.done || !todo.remind || at == null || at <= System.currentTimeMillis()) {
            cancel(context, todo.id)
            return
        }
        setAlarm(context, at, todoIntent(context, todo.id, ACTION_REMIND))
    }

    fun cancel(context: Context, id: Long) {
        context.getSystemService(AlarmManager::class.java).cancel(todoIntent(context, id, ACTION_REMIND))
        NotificationManagerCompat.from(context).cancel(notificationId(id))
    }

    private fun dailyIntent(context: Context) = PendingIntent.getBroadcast(
        context, DAILY_REQUEST,
        Intent(context, NotesReminderReceiver::class.java).setAction(ACTION_DAILY),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    /** Next daily-digest time on an enabled weekday, or null if off. */
    fun nextDaily(prefs: NotesPrefs, now: Long = System.currentTimeMillis()): Long? {
        if (!prefs.dailyEnabled || prefs.weekdays and 0b1111111 == 0) return null
        val c = Calendar.getInstance().apply {
            timeInMillis = now; set(Calendar.HOUR_OF_DAY, prefs.dailyHour); set(Calendar.MINUTE, prefs.dailyMinute)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        repeat(8) {
            val dayBit = 1 shl (c.get(Calendar.DAY_OF_WEEK) - 1)
            if (c.timeInMillis > now && prefs.weekdays and dayBit != 0) return c.timeInMillis
            c.add(Calendar.DAY_OF_YEAR, 1)
        }
        return null
    }

    fun scheduleDaily(context: Context) {
        val am = context.getSystemService(AlarmManager::class.java)
        val pi = dailyIntent(context)
        val at = nextDaily(NotesPrefs(context))
        if (at == null) am.cancel(pi) else setAlarm(context, at, pi)
    }

    fun notificationId(todoId: Long): Int = 40_000 + (todoId % 1_000_000).toInt()

    private fun openIntent(context: Context): PendingIntent = PendingIntent.getActivity(
        context, 4242,
        Intent(Intent.ACTION_VIEW, DeepLinks.tool(ToolId.Notes, null).toUri(), context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    internal fun canNotify(context: Context): Boolean =
        (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            NotificationManagerCompat.from(context).areNotificationsEnabled()

    fun showTodo(context: Context, todo: TodoEntity) {
        if (!canNotify(context)) return
        val channel = ensureChannel(context)
        val n = NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_stat_snapdeft)
            .setColor(ContextCompat.getColor(context, R.color.snapdeft_red))
            .setContentTitle(todo.title)
            .setContentText(todo.notes.ifBlank { context.getString(R.string.notes_reminder_due) })
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openIntent(context))
            .addAction(0, context.getString(R.string.notes_mark_done), todoIntent(context, todo.id, ACTION_DONE))
            .build()
        try {
            NotificationManagerCompat.from(context).notify(notificationId(todo.id), n)
        } catch (_: SecurityException) {
        }
    }

    fun showDaily(context: Context, open: Int) {
        if (!canNotify(context)) return
        val channel = ensureChannel(context)
        val text = if (open == 0) context.getString(R.string.notes_daily_none)
        else context.resources.getQuantityString(R.plurals.notes_daily_count, open, open)
        val n = NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_stat_snapdeft)
            .setColor(ContextCompat.getColor(context, R.color.snapdeft_red))
            .setContentTitle(context.getString(R.string.notes_daily_title))
            .setContentText(text)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(openIntent(context))
            .build()
        try {
            NotificationManagerCompat.from(context).notify(39_999, n)
        } catch (_: SecurityException) {
        }
    }
}

/** Fires to-do reminders, the daily digest, and the "Mark done" notification action. */
class NotesReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val pending = goAsync()
        AppGraph.appScope.launch {
            try {
                val repo = NotesGraph.repo
                when (intent.action) {
                    NotesReminders.ACTION_REMIND -> {
                        val todo = repo.todo(intent.getLongExtra(NotesReminders.EXTRA_ID, -1))
                        if (todo != null && !todo.done) NotesReminders.showTodo(context, todo)
                    }
                    NotesReminders.ACTION_DONE -> {
                        val id = intent.getLongExtra(NotesReminders.EXTRA_ID, -1)
                        repo.setDone(id, true)
                    }
                    NotesReminders.ACTION_DAILY -> {
                        NotesReminders.showDaily(context, repo.todayOpen(99).size)
                        NotesReminders.scheduleDaily(context)
                    }
                }
            } finally {
                pending.finish()
            }
        }
    }
}

/** Re-arms reminders after reboot, app update, clock/timezone change or exact-alarm grant. */
class NotesBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action !in ACTIONS) return
        val pending = goAsync()
        AppGraph.appScope.launch {
            try {
                BoardReminders.arm(context)
                NotesGraph.repo.rescheduleAll()
            } finally {
                pending.finish()
            }
        }
    }

    private companion object {
        val ACTIONS = setOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_TIME_CHANGED)
    }
}
