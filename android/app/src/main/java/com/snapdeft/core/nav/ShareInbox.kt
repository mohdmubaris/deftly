package com.snapdeft.core.nav

import android.net.Uri
import com.snapdeft.core.tools.ToolId
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Files shared into Snapdeft ("Send to Snapdeft"), waiting for the user to pick a tool. */
data class SharedFiles(val uris: List<Uri>, val mime: String?)

/**
 * Holds pending navigation from outside the Compose tree (intents, notifications) and the files a
 * tool was opened with. Tools call [takeFiles] once when they start.
 */
class ShareInbox {
    private val _pendingShare = MutableStateFlow<SharedFiles?>(null)
    val pendingShare: StateFlow<SharedFiles?> = _pendingShare.asStateFlow()

    private val _pendingDestination = MutableStateFlow<Destination?>(null)
    val pendingDestination: StateFlow<Destination?> = _pendingDestination.asStateFlow()

    private val toolFiles = mutableMapOf<ToolId, List<Uri>>()

    fun offerShare(files: SharedFiles) { _pendingShare.value = files }
    fun clearShare() { _pendingShare.value = null }

    fun offerDestination(destination: Destination) { _pendingDestination.value = destination }
    fun clearDestination() { _pendingDestination.value = null }

    @Synchronized
    fun putFiles(tool: ToolId, uris: List<Uri>) { toolFiles[tool] = uris }

    /** Returns (and forgets) the files a tool was opened with. */
    @Synchronized
    fun takeFiles(tool: ToolId): List<Uri> = toolFiles.remove(tool).orEmpty()
}
