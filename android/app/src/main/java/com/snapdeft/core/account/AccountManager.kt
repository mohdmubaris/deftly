package com.snapdeft.core.account

import com.snapdeft.core.auth.AuthManager
import com.snapdeft.core.network.ApiClient
import com.snapdeft.core.network.Me
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import com.snapdeft.core.push.PushRegistrar
import com.snapdeft.core.settings.SettingsRepository

/** Sign-out and account deletion, including the local clean-up the stores require. */
class AccountManager(
    private val auth: AuthManager,
    private val api: ApiClient,
    private val settings: SettingsRepository,
    private val push: PushRegistrar,
    private val clearReminders: () -> Unit,
) {
    private val _me = MutableStateFlow<Me?>(null)

    /** The signed-in user's server profile: plan + AI credits meter (`GET /api/v1/me`). */
    val me: StateFlow<Me?> = _me.asStateFlow()

    /** Refreshes [me]; failures keep the last value (offline-friendly). */
    suspend fun refreshMe() {
        if (auth.currentUser == null) {
            _me.value = null
            return
        }
        runCatching { api.me() }.onSuccess { _me.value = it }
    }

    /** Unregisters push (best effort), signs out of Firebase + Credential Manager, clears account state. */
    suspend fun signOut() {
        push.unregister()
        auth.signOut()
        settings.clearAccountState()
        clearReminders()
        _me.value = null
    }

    /**
     * `DELETE /api/v1/me` (deletes the Firebase user, profile, usage counters and devices on the
     * server), then signs out locally and wipes account-linked local data. Files stay on the device.
     * Throws [com.snapdeft.core.network.ApiException] if the server call fails (nothing is changed).
     */
    suspend fun deleteAccount() {
        api.deleteMe()
        settings.setRegisteredPushToken(null)
        auth.signOut()
        settings.clearAccountState()
        clearReminders()
        _me.value = null
    }
}
