package app.deftly

import android.app.Application
import kotlinx.coroutines.launch

class DeftlyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        AppGraph.init(this)
        AppGraph.notifier.ensureChannels()
        AppGraph.appScope.launch {
            runCatching { AppGraph.config.refresh() }
            runCatching { AppGraph.push.registerIfPossible() }
        }
    }
}
