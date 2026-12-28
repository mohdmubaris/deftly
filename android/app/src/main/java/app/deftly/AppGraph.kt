package app.deftly

import app.deftly.core.auth.PasskeyManager
import app.deftly.core.billing.BillingManager
import android.app.Application
import android.os.Build
import app.deftly.core.account.AccountManager
import app.deftly.core.auth.AuthManager
import app.deftly.core.data.DeftlyDatabase
import app.deftly.core.data.LibraryRepository
import app.deftly.core.files.FileStore
import app.deftly.core.nav.ShareInbox
import app.deftly.core.network.ApiClient
import app.deftly.core.network.ConfigRepository
import app.deftly.core.notifications.TaskNotifier
import app.deftly.core.push.PushRegistrar
import app.deftly.core.settings.SettingsRepository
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
    val db: DeftlyDatabase by lazy { DeftlyDatabase.build(app) }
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
    val account: AccountManager by lazy { AccountManager(auth, api, settings, push) }
    val passkeys: PasskeyManager by lazy { PasskeyManager(auth, api) }
    val inbox: ShareInbox by lazy { ShareInbox() }
    val billing: BillingManager by lazy { BillingManager(app, appScope) { id, token -> api.verifyGooglePurchase(id, token) } }
}
