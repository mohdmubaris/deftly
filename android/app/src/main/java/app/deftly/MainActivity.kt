package app.deftly

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.IntentCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import app.deftly.core.nav.DeepLinks
import app.deftly.core.nav.Destination
import app.deftly.core.tools.ToolId
import app.deftly.core.nav.SharedFiles
import app.deftly.ui.DeftlyRoot

/**
 * Single activity. Handles deep links (`deftly://…`, `https://deftly.app/tools/…`), app shortcuts,
 * widget taps, notification taps (FCM `data.deeplink`) and the "Send to Deftly" share target.
 * Extends AppCompatActivity (a FragmentActivity) for BiometricPrompt and per-app language.
 */
class MainActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        // Fade the animated splash into the app (skipped when animations are off).
        splash.setOnExitAnimationListener { provider ->
            if (!android.animation.ValueAnimator.areAnimatorsEnabled()) {
                provider.remove()
            } else {
                provider.view.animate().alpha(0f).setDuration(220).withEndAction { provider.remove() }.start()
            }
        }
        if (savedInstanceState == null) {
            handleIntent(intent)
            AppGraph.billing.syncPending()
        }
        setContent { DeftlyRoot() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    private fun handleIntent(intent: Intent?) {
        intent ?: return
        val inbox = AppGraph.inbox
        when (intent.action) {
            Intent.ACTION_SEND -> {
                val uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
                if (uri != null && isShareable(uri)) inbox.offerShare(SharedFiles(listOf(uri), intent.type))
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                val uris = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java).orEmpty().filter(::isShareable)
                if (uris.isNotEmpty()) inbox.offerShare(SharedFiles(uris, intent.type))
            }
            else -> {
                val data = intent.data
                if (intent.action == Intent.ACTION_VIEW && data?.scheme == "content") {
                    if (isShareable(data)) openFile(data, intent.type ?: contentResolver.getType(data))
                    return
                }
                val link = intent.dataString ?: intent.getStringExtra("deeplink")
                val target = DeepLinks.parse(link, setOf(webHost(), "www." + webHost())) ?: return
                // A web page may open a tool, but never start one of its actions
                // (e.g. recording). Widgets, shortcuts and notifications name this activity.
                val external = intent.hasCategory(Intent.CATEGORY_BROWSABLE)
                inbox.offerDestination(if (external && target is Destination.Tool) target.copy(action = null) else target)
            }
        }
    }

    /**
     * Secu28: other apps may only hand over content they own. A file:// path or our own provider would let
     * them make Deftly open its private files (confused deputy, CWE-441).
     */
    private fun isShareable(uri: Uri): Boolean = uri.scheme == "content" && uri.authority?.substringAfterLast('@') != "$packageName.files"

    /** "Open with Deftly": PDFs go straight to PDF Studio, images let the user pick a tool. */
    private fun openFile(uri: Uri, type: String?) {
        if (type == "application/pdf") {
            AppGraph.inbox.putFiles(ToolId.PdfEditor, listOf(uri))
            AppGraph.inbox.offerDestination(Destination.Tool(ToolId.PdfEditor))
        } else {
            AppGraph.inbox.offerShare(SharedFiles(listOf(uri), type))
        }
    }

    private fun webHost(): String = runCatching { Uri.parse(BuildConfig.WEB_BASE_URL).host }.getOrNull() ?: "deftly.app"
}
