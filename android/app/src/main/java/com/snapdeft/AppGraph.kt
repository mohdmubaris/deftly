package com.snapdeft

import com.snapdeft.core.auth.PasskeyManager
import com.snapdeft.core.billing.BillingManager
import android.app.Application
import android.os.Build
import com.snapdeft.core.account.AccountManager
import com.snapdeft.features.notes.BoardReminders
import com.snapdeft.core.auth.AuthManager
import com.snapdeft.core.data.SnapdeftDatabase
import com.snapdeft.core.data.LibraryRepository
import com.snapdeft.core.files.FileStore
import com.snapdeft.core.nav.ShareInbox
import com.snapdeft.core.network.ApiClient
import com.snapdeft.core.network.ConfigRepository
import com.snapdeft.core.notifications.TaskNotifier
import com.snapdeft.core.push.PushRegistrar
import com.snapdeft.core.settings.SettingsRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/**
 * Tiny service locator (no DI framework). Everything is created lazily on first use; features
 * reach shared services through here.
 */
object AppGraph {
    lateinit var app: Application
        private set

    fun init(application: Application) {
        app = application
    }

    /** Lives as long as the process; use for work that must outlive a screen. */
    val appScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    val settings: SettingsRepository by lazy { SettingsRepository(app) }
    val db: SnapdeftDatabase by lazy { SnapdeftDatabase.build(app) }
    val files: FileStore by lazy { FileStore(app) }
    val library: LibraryRepository by lazy { LibraryRepository(db, files) }
    val auth: AuthManager by lazy { AuthManager(app) }
    val api: ApiClient by lazy {
        ApiClient(
            baseUrl = BuildConfig.API_BASE_URL,
            tokenProvider = auth,
            appVersion = BuildConfig.VERSION_NAME,
            osVersion = Build.VERSION.RELEASE ?: "",
        )
    }
    val config: ConfigRepository by lazy { ConfigRepository(api, settings) }
    val notifier: TaskNotifier by lazy { TaskNotifier(app) }
    val push: PushRegistrar by lazy { PushRegistrar(app, api, settings, auth) }
    val account: AccountManager by lazy { AccountManager(auth, api, settings, push) { BoardReminders.clear(app) } }
    val passkeys: PasskeyManager by lazy { PasskeyManager(auth, api) }
    val inbox: ShareInbox by lazy { ShareInbox() }
    val billing: BillingManager by lazy { BillingManager(app, appScope) { id, token -> api.verifyGooglePurchase(id, token) } }
}
