package com.snapdeft.core.push

import android.content.Context
import com.snapdeft.core.auth.AuthManager
import com.snapdeft.core.network.ApiClient
import com.snapdeft.core.settings.SettingsRepository
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.util.Locale
import kotlinx.coroutines.tasks.await

/**
 * FCM registration (`POST /api/v1/devices`). Only when Firebase is configured, the user is signed
 * in and announcements are on. The server subscribes the token to topics `all` + `android`.
 */
class PushRegistrar(
    private val context: Context,
    private val api: ApiClient,
    private val settings: SettingsRepository,
    private val auth: AuthManager,
) {
    val isAvailable: Boolean get() = FirebaseApp.getApps(context).isNotEmpty()

    suspend fun registerIfPossible(force: Boolean = false) {
        if (!isAvailable || auth.currentUser == null) return
        if (!settings.current().announcements) return
        val token = runCatching { FirebaseMessaging.getInstance().token.await() }.getOrNull() ?: return
        register(token, force)
    }

    suspend fun onNewToken(token: String) {
        if (!isAvailable || auth.currentUser == null) return
        if (!settings.current().announcements) return
        register(token, force = true)
    }

    private suspend fun register(token: String, force: Boolean) {
        if (!force && settings.registeredPushToken() == token) return
        runCatching { api.registerDevice(token, Locale.getDefault().language) }
            .onSuccess { settings.setRegisteredPushToken(token) }
    }

    /** `DELETE /api/v1/devices` (best effort) — on sign-out or when announcements are turned off. */
    suspend fun unregister() {
        val token = settings.registeredPushToken() ?: return
        runCatching { api.unregisterDevice(token) }
        settings.setRegisteredPushToken(null)
    }
}
