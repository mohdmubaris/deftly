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
        if (savedInstanceState == null) handleIntent(intent)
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
                if (uri != null) inbox.offerShare(SharedFiles(listOf(uri), intent.type))
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                val uris = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
                if (uris.isNotEmpty()) inbox.offerShare(SharedFiles(uris, intent.type))
            }
            else -> {
                val link = intent.dataString ?: intent.getStringExtra("deeplink")
                DeepLinks.parse(link, setOf(webHost(), "www." + webHost()))?.let(inbox::offerDestination)
            }
        }
    }

    private fun webHost(): String = runCatching { Uri.parse(BuildConfig.WEB_BASE_URL).host }.getOrNull() ?: "deftly.app"
}
