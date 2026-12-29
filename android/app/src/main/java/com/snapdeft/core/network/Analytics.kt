package com.snapdeft.core.network

import com.snapdeft.AppGraph
import com.snapdeft.core.tools.ToolId
import kotlinx.coroutines.launch
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Anonymous usage counts for the dashboard: which screens and tools are used. The id is random and
 * new at every launch. No account, device or advertising id. Off switch: More > Privacy.
 */
object Analytics {
    private val sid = UUID.randomUUID().toString()
    private val first = AtomicBoolean(true)

    fun screen(path: String) = send(CollectEvent("pageview", path = path))
    fun toolOpen(tool: ToolId) = send(CollectEvent("tool_open", tool = tool.id))
    fun toolUse(tool: String) = send(CollectEvent("tool_use", tool = tool))
    fun aiUse(feature: String) = send(CollectEvent("ai_use", feature = feature))

    private fun send(event: CollectEvent) {
        AppGraph.appScope.launch {
            if (!AppGraph.settings.current().usageStats) return@launch
            AppGraph.api.collect(sid, if (first.getAndSet(false)) event.copy(newSession = true) else event)
        }
    }
}
