package com.snapdeft.features.notes

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.core.net.toUri
import com.snapdeft.AppGraph
import com.snapdeft.BuildConfig
import com.snapdeft.R
import com.snapdeft.core.network.BoardReminder
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json

/**
 * Reminders set on boards (`GET /api/v1/reminders`), kept as alarms so they ring even when
 * Snapdeft is closed or the phone is offline.
 */
object BoardReminders {
    const val ACTION = "com.snapdeft.boards.REMIND"
    const val EXTRA_ID = "id"
    private const val KEY = "list"
    private val json = Json { ignoreUnknownKeys = true }
    private val serializer = ListSerializer(BoardReminder.serializer())

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences("board_reminders", Context.MODE_PRIVATE)

    private fun saved(context: Context): List<BoardReminder> =
        prefs(context).getString(KEY, null)?.let { runCatching { json.decodeFromString(serializer, it) }.getOrNull() }.orEmpty()

    /** Fetches the list and sets the alarms again. Returns how many are coming. */
    suspend fun sync(context: Context): Int {
        val list = if (AppGraph.auth.currentUser == null) emptyList()
        else runCatching { AppGraph.api.reminders().reminders }.getOrNull() ?: return 0
        val now = System.currentTimeMillis()
        val next = list.filter { it.at > now }.sortedBy { it.at }.take(100)
        clear(context)
        prefs(context).edit { putString(KEY, json.encodeToString(serializer, next)) }
        arm(context)
        return next.size
    }

    /** Takes every alarm off; also when someone signs out. */
    fun clear(context: Context) {
        val am = context.getSystemService(AlarmManager::class.java)
        saved(context).forEach { am.cancel(alarm(context, it.id)) }
        prefs(context).edit { remove(KEY) }
    }

    /** Sets the alarms from what is saved on the phone (after a restart too). */
    fun arm(context: Context) {
        val now = System.currentTimeMillis()
        saved(context).filter { it.at > now }.forEach { NotesReminders.setAlarm(context, it.at, alarm(context, it.id)) }
    }

    private fun alarm(context: Context, id: String): PendingIntent = PendingIntent.getBroadcast(
        context, id.hashCode(),
        Intent(context, BoardReminderReceiver::class.java).setAction(ACTION).putExtra(EXTRA_ID, id),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    fun show(context: Context, id: String) {
        val r = saved(context).find { it.id == id } ?: return
        if (!NotesReminders.canNotify(context)) return
        val url = BuildConfig.WEB_BASE_URL.trimEnd('/').toUri().buildUpon().appendPath("boards").appendQueryParameter("b", r.board).build()
        val open = PendingIntent.getActivity(
            context, r.board.hashCode(),
            Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val n = NotificationCompat.Builder(context, NotesReminders.ensureChannel(context))
            .setSmallIcon(R.drawable.ic_stat_snapdeft)
            .setColor(ContextCompat.getColor(context, R.color.snapdeft_red))
            .setContentTitle(r.title)
            .setContentText(r.name)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build()
        try {
            NotificationManagerCompat.from(context).notify("board", id.hashCode(), n)
        } catch (_: SecurityException) {
        }
    }
}

class BoardReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == BoardReminders.ACTION) intent.getStringExtra(BoardReminders.EXTRA_ID)?.let { BoardReminders.show(context, it) }
    }
}
