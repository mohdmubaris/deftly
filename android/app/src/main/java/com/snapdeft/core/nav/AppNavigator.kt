package com.snapdeft.core.nav

import android.net.Uri
import androidx.compose.runtime.staticCompositionLocalOf
import com.snapdeft.core.tools.ToolId

/** App-level navigation available to every feature via [LocalAppNavigator]. */
interface AppNavigator {
    /** Opens a tool (optionally with a [com.snapdeft.core.tools.ToolActions] action). */
    fun openTool(tool: ToolId, action: String? = null)

    /** Opens a tool with files to work on (share target, Library "Send to…"). */
    fun openToolWith(tool: ToolId, uris: List<Uri>, action: String? = null)

    /** Sign in / create account. */
    fun openSignIn()

    fun openLibrary(filter: String? = null)

    /** Settings sub-screens: "appearance", "storage", "profile" (My details), "notifications", "about". */
    fun openSettings(section: String? = null)

    /** Opens a web page from the configured web base URL, e.g. "/privacy". */
    fun openWeb(path: String)

    fun back()
}

val LocalAppNavigator = staticCompositionLocalOf<AppNavigator> {
    object : AppNavigator {
        override fun openTool(tool: ToolId, action: String?) = Unit
        override fun openToolWith(tool: ToolId, uris: List<Uri>, action: String?) = Unit
        override fun openSignIn() = Unit
        override fun openLibrary(filter: String?) = Unit
        override fun openSettings(section: String?) = Unit
        override fun openWeb(path: String) = Unit
        override fun back() = Unit
    }
}
