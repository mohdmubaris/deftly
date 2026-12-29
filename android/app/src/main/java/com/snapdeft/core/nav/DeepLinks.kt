package com.snapdeft.core.nav

import com.snapdeft.core.tools.ToolId
import java.net.URI
import java.net.URLDecoder

/** Where a deep link, shortcut, widget, notification or share should take the user. Pure. */
sealed interface Destination {
    data object Home : Destination
    data object Tools : Destination
    data class Library(val filter: String? = null) : Destination
    data class Settings(val section: String? = null) : Destination
    data class Tool(val tool: ToolId, val action: String? = null) : Destination
    data object SignIn : Destination
}

/**
 * Parses `snapdeft://tool/{id}?action=…`, `snapdeft://library`, `snapdeft://settings[/section]`,
 * `snapdeft://home`, `snapdeft://tools` and `https://<host>/tools/{slug}` (host from build config).
 */
object DeepLinks {
    const val SCHEME = "snapdeft"

    fun tool(id: ToolId, action: String? = null): String =
        if (action == null) "$SCHEME://tool/${id.id}" else "$SCHEME://tool/${id.id}?action=${encode(action)}"

    fun parse(link: String?, webHosts: Set<String> = setOf("snapdeft.com", "www.snapdeft.com")): Destination? {
        if (link.isNullOrBlank()) return null
        val uri = runCatching { URI(link.trim()) }.getOrNull() ?: return null
        val scheme = uri.scheme?.lowercase() ?: return null
        val query = parseQuery(uri.rawQuery)
        return when (scheme) {
            SCHEME -> {
                // snapdeft://tool/scanner → host = "tool", path = "/scanner"
                val host = uri.host?.lowercase() ?: uri.authority?.lowercase()
                val segments = uri.path.orEmpty().split('/').filter { it.isNotBlank() }
                when (host) {
                    "tool" -> ToolId.fromId(segments.firstOrNull())?.let { Destination.Tool(it, query["action"]) }
                    "library" -> Destination.Library(segments.firstOrNull() ?: query["filter"])
                    "settings" -> Destination.Settings(segments.firstOrNull() ?: query["section"])
                    "home" -> Destination.Home
                    "signin", "auth" -> Destination.SignIn
                    "tools" -> ToolId.fromId(segments.firstOrNull())?.let { Destination.Tool(it, query["action"]) } ?: Destination.Tools
                    else -> null
                }
            }
            "https", "http" -> {
                val host = uri.host?.lowercase() ?: return null
                if (host !in webHosts) return null
                val segments = uri.path.orEmpty().split('/').filter { it.isNotBlank() }
                when {
                    segments.firstOrNull() == "tools" && segments.size >= 2 ->
                        ToolId.fromSlug(segments[1])?.let { Destination.Tool(it, query["action"]) }
                    segments.firstOrNull() == "tools" -> Destination.Tools
                    else -> null
                }
            }
            else -> null
        }
    }

    private fun parseQuery(raw: String?): Map<String, String> =
        raw.orEmpty().split('&').mapNotNull { part ->
            if (part.isBlank()) return@mapNotNull null
            val k = part.substringBefore('=')
            val v = part.substringAfter('=', "")
            decode(k) to decode(v)
        }.toMap()

    private fun decode(s: String): String = runCatching { URLDecoder.decode(s, "UTF-8") }.getOrDefault(s)

    private fun encode(s: String): String = java.net.URLEncoder.encode(s, "UTF-8")
}

/** Where a dashboard `href` leads: an in-app destination or an external https URL. */
sealed interface LinkTarget {
    data class InApp(val destination: Destination) : LinkTarget
    data class External(val url: String) : LinkTarget
}

object Hrefs {
    /** "/tools/<slug>", "/pricing", "/library", "snapdeft://…" → in-app; other "/path" → website; https → browser. */
    fun resolve(href: String, webBase: String): LinkTarget? {
        val h = href.trim()
        return when {
            h.isEmpty() -> null
            h.startsWith("snapdeft://") -> DeepLinks.parse(h)?.let { LinkTarget.InApp(it) }
            h == "/pricing" || h.startsWith("/pricing#") || h.startsWith("/pricing?") -> LinkTarget.InApp(Destination.Settings("plans"))
            h == "/tools" -> LinkTarget.InApp(Destination.Tools)
            h.startsWith("/tools/") -> DeepLinks.parse("https://snapdeft.com$h")?.let { LinkTarget.InApp(it) }
                ?: LinkTarget.External(webBase.trimEnd('/') + h)
            h.startsWith("/") -> LinkTarget.External(webBase.trimEnd('/') + h)
            h.startsWith("https://") -> DeepLinks.parse(h)?.let { LinkTarget.InApp(it) } ?: LinkTarget.External(h)
            else -> null
        }
    }
}
