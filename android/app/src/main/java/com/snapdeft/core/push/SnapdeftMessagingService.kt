package com.snapdeft.core.push

import android.annotation.SuppressLint
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.notifications.NotificationChannels
import com.snapdeft.core.notifications.NotificationIds
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.snapdeft.features.notes.BoardReminders
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Receives Snapdeft announcements. Payload (docs/API.md):
 * `{ notification: { title, body }, data: { type, campaignId, deeplink } }`.
 * In the background the system shows `notification` itself and a tap opens MainActivity with the
 * `data` keys as extras (MainActivity reads `deeplink`). In the foreground we post it here.
 */
class SnapdeftMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        AppGraph.appScope.launch { AppGraph.push.onNewToken(token) }
    }

    @SuppressLint("MissingPermission")
    override fun onMessageReceived(message: RemoteMessage) {
        if (message.data["type"] == "reminders") {
            // Already on a background thread; the service stays alive until this returns.
            runBlocking { withTimeoutOrNull(9_000) { BoardReminders.sync(applicationContext) } }
            return
        }
        val title = message.notification?.title ?: message.data["title"] ?: return
        val body = message.notification?.body ?: message.data["body"].orEmpty()
        val deeplink = message.data["deeplink"]
        val notifier = AppGraph.notifier
        if (!notifier.canPost()) return
        val id = NotificationIds.PUSH_BASE + ((message.data["campaignId"] ?: message.messageId ?: title).hashCode() and 0xFFF)
        val n = NotificationCompat.Builder(this, NotificationChannels.ANNOUNCEMENTS)
            .setSmallIcon(R.drawable.ic_stat_snapdeft)
            .setColor(ContextCompat.getColor(this, R.color.snapdeft_red))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(notifier.openIntent(deeplink, id))
            .build()
        NotificationManagerCompat.from(this).notify(id, n)
    }
}
