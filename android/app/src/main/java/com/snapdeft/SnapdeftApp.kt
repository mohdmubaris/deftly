package com.snapdeft

import android.app.Application
import kotlinx.coroutines.launch

class SnapdeftApp : Application() {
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
