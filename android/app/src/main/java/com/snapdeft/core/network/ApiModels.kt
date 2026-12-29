package com.snapdeft.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

// ---- GET /api/v1/config -------------------------------------------------------------------

@Serializable
data class ToolConfig(val enabled: Boolean = true, val badge: String? = null)

@Serializable
data class FeatureFlags(
    val aiChat: Boolean = true,
    val aiOcr: Boolean = true,
    val aiFormFill: Boolean = true,
    val transcription: Boolean = true,
    val summaries: Boolean = true,
    val aiBackgrounds: Boolean = true,
    val priceCheck: Boolean = true,
    val remoteBackgroundRemoval: Boolean = false,
)

@Serializable
data class Banner(val enabled: Boolean = false, val text: String = "", val url: String? = null)

@Serializable
data class StoreLinks(val appStore: String? = null, val playStore: String? = null)

@Serializable
data class Limits(
    val aiRequestsPerDay: Int = 5,
    val maxUploadMb: Int = 25,
    val maxPdfChars: Int = 400_000,
)

@Serializable
data class MinAppVersion(val ios: String = "1.0.0", val android: String = "1.0.0")

/** A promo banner from `/config` → `promos` (enabled ones only), managed in the dashboard. */
@Serializable
data class Promo(
    val id: String = "",
    val title: String = "",
    val subtitle: String = "",
    val cta: String = "",
    /** "/tools/<slug>", "/pricing", any "/path", "https://…" or "snapdeft://…". */
    val href: String = "",
    /** Emoji key from web/src/lib/emoji.ts (robot, gem, rocket, starstruck, …). */
    val emoji: String = "sparkles",
    /** red | dark | lavender | mint | peach | sky | butter */
    val tone: String = "red",
    val enabled: Boolean = true,
)

/** `/config` → `content`: dashboard-managed copy. */
@Serializable
data class SiteContent(
    val heroEyebrow: String = "",
    val heroTitle: String = "",
    val heroHighlight: String = "",
    val heroSubtitle: String = "",
    val ctaPrimary: String = "",
    val ctaSecondary: String = "",
    /** e.g. "Hello, {name} 👋" */
    val appGreeting: String = "",
    val faq: List<Faq> = emptyList(),
) {
    @Serializable
    data class Faq(val q: String = "", val a: String = "")
}

@Serializable
data class PaidPlan(
    val name: String = "",
    val tagline: String = "",
    val monthly: Double = 0.0,
    val yearly: Double = 0.0,
    val creditsPerMonth: Int = 0,
    val perks: List<String> = emptyList(),
)

/** `/config` → `plans` (dashboard-editable; defaults match DESIGN.md). */
@Serializable
data class PlansConfig(
    val purchasesEnabled: Boolean = false,
    val currency: String = "USD",
    val freePerks: List<String> = listOf("All 6 tools, unlimited on your device", "No watermarks, no ads", "3 AI credits every day", "Files stay on your device"),
    val plus: PaidPlan = PaidPlan("Plus", "For everyday AI help", 2.99, 23.99, 300, listOf("300 AI credits a month", "Recordings up to 2 hours", "Batch AI backgrounds")),
    val pro: PaidPlan = PaidPlan("Pro", "For work and small business", 6.99, 54.99, 1000, listOf("1,000 AI credits a month", "Recordings up to 4 hours", "Priority processing")),
)

/** A plan as the Plans screen shows it. */
data class Plan(
    /** free | plus | pro */
    val id: String,
    val name: String,
    val tagline: String,
    val credits: Int,
    /** day | month */
    val creditsPeriod: String,
    val priceMonthly: String?,
    val priceYearly: String?,
    val features: List<String>,
    /** Play Billing product ids by period ("monthly" / "yearly"). */
    val productIds: Map<String, String> = emptyMap(),
) {
    companion object {
        /** One-time pack of extra AI credits. */
        const val CREDIT_PACK = "snapdeft.credits.100"
        val ProductIds = listOf("snapdeft.plus.monthly", "snapdeft.plus.yearly", "snapdeft.pro.monthly", "snapdeft.pro.yearly")

        fun from(config: PlansConfig, freePerDay: Int): List<Plan> {
            val fmt = { v: Double -> runCatching {
                java.text.NumberFormat.getCurrencyInstance().apply { currency = java.util.Currency.getInstance(config.currency) }.format(v)
            }.getOrDefault("$v") }
            fun paid(id: String, p: PaidPlan) = Plan(
                id, p.name, p.tagline, p.creditsPerMonth, "month", fmt(p.monthly), fmt(p.yearly), p.perks,
                mapOf("monthly" to "snapdeft.$id.monthly", "yearly" to "snapdeft.$id.yearly"),
            )
            return listOf(
                Plan("free", "Free", "", freePerDay, "day", fmt(0.0), fmt(0.0), config.freePerks),
                paid("plus", config.plus),
                paid("pro", config.pro),
            )
        }

        val Defaults: List<Plan> get() = from(PlansConfig(), 5)
    }
}

@Serializable
data class RemoteConfig(
    val tools: Map<String, ToolConfig> = emptyMap(),
    val features: FeatureFlags = FeatureFlags(),
    val banner: Banner = Banner(),
    val links: StoreLinks = StoreLinks(),
    val pcComingSoon: Boolean = true,
    val maintenance: Boolean = false,
    val limits: Limits = Limits(),
    val minAppVersion: MinAppVersion = MinAppVersion(),
    val promos: List<Promo> = DefaultPromos,
    val plans: PlansConfig = PlansConfig(),
    val content: SiteContent = SiteContent(appGreeting = "Hello, {name} 👋"),
) {
    val activePromos: List<Promo> get() = promos.filter { it.enabled && it.title.isNotBlank() }
    val effectivePlans: List<Plan> get() = Plan.from(plans, limits.aiRequestsPerDay.takeIf { it > 0 } ?: 5)

    fun tool(id: String): ToolConfig = tools[id] ?: ToolConfig()
    fun isToolEnabled(id: String): Boolean = tool(id).enabled

    companion object {
        /** Offline defaults: every on-device tool on, no badges, no banner. */
        val Defaults = RemoteConfig()

        /** Offline defaults mirroring the dashboard's defaults. */
        val DefaultPromos = listOf(
            Promo("chat-pdf", "Chat with any PDF", "Ask questions, get answers with page numbers", "Try it", "/tools/pdf-scanner", "robot", "red"),
            Promo("plus", "Snapdeft Plus", "300 AI credits a month", "See plans", "/pricing", "gem", "lavender"),
            Promo("whatsapp", "Fit under 16 MB", "Shrink any video for WhatsApp in one tap", "Compress", "/tools/compressor", "rocket", "mint"),
            Promo("cutout", "Product shots", "Remove backgrounds, free on your device", "Open", "/tools/background-remover", "starstruck", "peach"),
        )
    }
}

// ---- Account ------------------------------------------------------------------------------

@Serializable
data class Usage(val aiRequestsToday: Int = 0, val aiRequestsPerDay: Int = 0)

/** `GET /me` → `credits`: the AI credits meter (DESIGN.md "Free vs AI, and plans"). */
@Serializable
data class Credits(
    /** free | plus | pro */
    val plan: String = "free",
    val unlimited: Boolean = false,
    /** day | month */
    val period: String = "day",
    val used: Int = 0,
    /** null when unlimited. */
    val limit: Int? = null,
    /** ISO-8601 time when the period resets. */
    val resetsAt: String? = null,
) {
    val remaining: Int? get() = if (unlimited) null else limit?.let { (it - used).coerceAtLeast(0) }

    /** 0..1 share used, or null when unlimited / unknown. */
    val fraction: Float? get() = if (unlimited) null else limit?.takeIf { it > 0 }?.let { (used.toFloat() / it).coerceIn(0f, 1f) }
}

/** A reminder set on a board. [at] is in milliseconds. */
@Serializable
data class BoardReminder(val id: String, val board: String, val name: String = "", val title: String, val at: Long)

@Serializable
data class BoardReminderList(val reminders: List<BoardReminder> = emptyList())

@Serializable
data class Me(
    val uid: String,
    val email: String? = null,
    val emailVerified: Boolean = false,
    /** free | plus | pro */
    val plan: String = "free",
    val credits: Credits = Credits(),
    val usage: Usage = Usage(),
)

@Serializable
data class OkResponse(val ok: Boolean = false, val topics: List<String> = emptyList())

@Serializable
data class DeviceRegistration(
    val token: String,
    val platform: String = "android",
    val locale: String,
    val appVersion: String,
)

@Serializable
data class DeviceToken(val token: String)

// ---- AI -----------------------------------------------------------------------------------

@Serializable
data class ChatMessage(val role: String, val content: String) {
    companion object {
        const val USER = "user"
        const val ASSISTANT = "assistant"
    }
}

@Serializable
data class PdfChatRequest(
    val documentName: String,
    val documentText: String,
    val messages: List<ChatMessage>,
)

@Serializable
data class OcrRequest(
    val image: String,
    val mediaType: String,
    val languages: List<String> = listOf("ar", "en"),
)

@Serializable
data class OcrResponse(val text: String = "", val language: String = "other")

@Serializable
data class FormField(
    val name: String,
    val label: String? = null,
    /** text | checkbox | dropdown | radio | date | signature */
    val type: String,
    val options: List<String>? = null,
)

@Serializable
data class FormFillRequest(val fields: List<FormField>, val profile: Map<String, String>)

/** Values are strings for text/dropdown fields and booleans for checkboxes. */
@Serializable
data class FormFillResponse(val values: Map<String, JsonElement> = emptyMap())

@Serializable
data class TranscriptSegment(
    val speaker: String? = null,
    val start: Double = 0.0,
    val end: Double = 0.0,
    val text: String = "",
)

@Serializable
data class TranscribeResponse(
    val text: String = "",
    val language: String? = null,
    val durationSec: Double? = null,
    val segments: List<TranscriptSegment> = emptyList(),
)

@Serializable
data class SummarizeRequest(
    val transcript: String,
    /** meeting | lecture | note */
    val kind: String = "note",
    val segments: List<TranscriptSegment>? = null,
)

@Serializable
data class ActionItem(val task: String, val owner: String? = null, val due: String? = null)

@Serializable
data class SummarizeResponse(
    val title: String = "",
    val summary: String = "",
    val keyPoints: List<String> = emptyList(),
    val actionItems: List<ActionItem> = emptyList(),
    val language: String? = null,
)

@Serializable
data class GenerateBackgroundRequest(
    val prompt: String,
    /** studio | nature | luxury | minimal | festive */
    val style: String = "studio",
    /** 1024x1024 | 1024x1536 | 1536x1024 */
    val size: String = "1024x1024",
)

@Serializable
data class GenerateBackgroundResponse(val image: String, val mediaType: String = "image/png")

// ---- Barcode lookup -----------------------------------------------------------------------

@Serializable
data class Product(
    val name: String? = null,
    val brand: String? = null,
    val imageUrl: String? = null,
    val category: String? = null,
)

@Serializable
data class Offer(
    val store: String,
    val price: Double? = null,
    val currency: String? = null,
    val url: String? = null,
)

@Serializable
data class SearchLink(val store: String, val url: String)

@Serializable
data class BarcodeLookupResponse(
    val code: String,
    val format: String? = null,
    val valid: Boolean = false,
    val product: Product? = null,
    val offers: List<Offer> = emptyList(),
    val searchLinks: List<SearchLink> = emptyList(),
)

// ---- Passkeys ---------------------------------------------------------------------------------

@Serializable
data class PasskeyLoginOptions(val challengeId: String, val options: kotlinx.serialization.json.JsonObject)

@Serializable
data class PasskeyLoginResult(val customToken: String? = null, val devToken: String? = null, val email: String? = null)

@Serializable
data class PasskeyRegistered(val ok: Boolean = false, val id: String = "", val name: String = "")

@Serializable
data class PasskeyInfo(
    val id: String,
    val name: String = "",
    val backedUp: Boolean = false,
    val createdAt: String = "",
    val lastUsedAt: String? = null,
)

@Serializable
data class PasskeyList(val passkeys: List<PasskeyInfo> = emptyList())

// ---- Voice → to-dos, billing, analytics ---------------------------------------------------------

@Serializable
data class AiTasksRequest(val text: String, val timeZone: String, val now: String, val locale: String? = null)

@Serializable
data class AiTodo(
    val title: String,
    val notes: String? = null,
    /** ISO-8601 instant. */
    val due: String? = null,
    /** True when only a day was mentioned, not a time. */
    val allDay: Boolean = false,
    /** low | medium | high */
    val priority: String = "medium",
)

@Serializable
data class AiTasksResponse(val tasks: List<AiTodo> = emptyList(), val summary: AiTasksSummary = AiTasksSummary())

@Serializable
data class AiTasksSummary(val title: String = "", val text: String = "")

@Serializable
data class BillingVerifyRequest(val productId: String, val purchaseToken: String)

@Serializable
data class BillingVerifyResponse(
    /** subscription | credits */
    val kind: String = "",
    val plan: String? = null,
    val active: Boolean = false,
    val granted: Boolean = false,
)

@Serializable
data class CollectEvent(
    /** pageview | tool_open | tool_use | ai_use | signup (the server rejects anything else) */
    val type: String,
    val path: String? = null,
    val tool: String? = null,
    val feature: String? = null,
    /** First event since the app was launched: counts a visit. */
    val newSession: Boolean? = null,
)

@Serializable
data class CollectRequest(
    /** Random id made at every launch. */
    val sid: String,
    val events: List<CollectEvent>,
    val platform: String = "android",
    val appVersion: String? = null,
)
