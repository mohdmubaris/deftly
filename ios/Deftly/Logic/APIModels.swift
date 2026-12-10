import Foundation

// MARK: - Errors

/// `{ "error": { "code": "<code>", "message": "<human text>" } }`
nonisolated struct APIErrorEnvelope: Decodable, Sendable {
    nonisolated struct Body: Decodable, Sendable {
        var code: String
        var message: String
    }
    var error: Body
}

nonisolated struct DeftlyAPIError: Error, LocalizedError, Equatable, Sendable {
    var status: Int
    var code: String
    var message: String
    /// Seconds from the `Retry-After` header (429).
    var retryAfter: Int?

    var errorDescription: String? { message }

    var isUnauthorized: Bool { status == 401 || code == "unauthorized" }
    var isRateLimited: Bool { status == 429 || code == "rate_limited" }
    var isUnavailable: Bool {
        status == 503 || ["provider_not_configured", "maintenance", "backend_not_configured", "tool_disabled"].contains(code)
    }

    /// Decodes the error envelope; falls back to a generic message for other bodies.
    static func decode(status: Int, data: Data, retryAfterHeader: String? = nil) -> DeftlyAPIError {
        let retry = retryAfterHeader.flatMap { Int($0.trimmingCharacters(in: .whitespaces)) }
        if let envelope = try? JSONDecoder().decode(APIErrorEnvelope.self, from: data) {
            return DeftlyAPIError(status: status, code: envelope.error.code, message: envelope.error.message, retryAfter: retry)
        }
        let code: String
        switch status {
        case 400: code = "invalid_request"
        case 401: code = "unauthorized"
        case 403: code = "forbidden"
        case 404: code = "not_found"
        case 413: code = "payload_too_large"
        case 429: code = "rate_limited"
        case 502: code = "provider_error"
        case 503: code = "maintenance"
        default: code = "http_\(status)"
        }
        return DeftlyAPIError(status: status, code: code,
                              message: "Something went wrong (HTTP \(status)). Please try again.",
                              retryAfter: retry)
    }

    static let offline = DeftlyAPIError(status: 0, code: "offline", message: "You're offline. On-device tools still work.")
    static let signInRequired = DeftlyAPIError(status: 401, code: "unauthorized", message: "Sign in to use AI features.")
    static let notConfigured = DeftlyAPIError(status: 503, code: "backend_not_configured", message: "This feature isn't available right now.")
}

// MARK: - Remote config (GET /api/v1/config)

nonisolated struct RemoteConfig: Codable, Equatable, Sendable {
    nonisolated struct ToolConfig: Codable, Equatable, Sendable {
        var enabled: Bool = true
        var badge: String?

        init(enabled: Bool = true, badge: String? = nil) {
            self.enabled = enabled
            self.badge = badge
        }

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            enabled = try c.decodeIfPresent(Bool.self, forKey: .enabled) ?? true
            badge = try c.decodeIfPresent(String.self, forKey: .badge)
        }
    }

    nonisolated struct Features: Codable, Equatable, Sendable {
        var aiChat = true
        var aiOcr = true
        var aiFormFill = true
        var transcription = true
        var summaries = true
        var aiBackgrounds = false
        var priceCheck = true
        var remoteBackgroundRemoval = false

        init() {}

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            let d = Features()
            aiChat = try c.decodeIfPresent(Bool.self, forKey: .aiChat) ?? d.aiChat
            aiOcr = try c.decodeIfPresent(Bool.self, forKey: .aiOcr) ?? d.aiOcr
            aiFormFill = try c.decodeIfPresent(Bool.self, forKey: .aiFormFill) ?? d.aiFormFill
            transcription = try c.decodeIfPresent(Bool.self, forKey: .transcription) ?? d.transcription
            summaries = try c.decodeIfPresent(Bool.self, forKey: .summaries) ?? d.summaries
            aiBackgrounds = try c.decodeIfPresent(Bool.self, forKey: .aiBackgrounds) ?? d.aiBackgrounds
            priceCheck = try c.decodeIfPresent(Bool.self, forKey: .priceCheck) ?? d.priceCheck
            remoteBackgroundRemoval = try c.decodeIfPresent(Bool.self, forKey: .remoteBackgroundRemoval) ?? d.remoteBackgroundRemoval
        }
    }

    nonisolated struct Banner: Codable, Equatable, Sendable {
        var enabled = false
        var text = ""
        var url: String?

        init() {}

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            enabled = try c.decodeIfPresent(Bool.self, forKey: .enabled) ?? false
            text = try c.decodeIfPresent(String.self, forKey: .text) ?? ""
            url = try c.decodeIfPresent(String.self, forKey: .url)
        }
    }

    nonisolated struct Limits: Codable, Equatable, Sendable {
        var aiRequestsPerDay = 50
        var maxUploadMb = 25
        var maxPdfChars = 400_000

        init() {}

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            aiRequestsPerDay = try c.decodeIfPresent(Int.self, forKey: .aiRequestsPerDay) ?? 50
            maxUploadMb = try c.decodeIfPresent(Int.self, forKey: .maxUploadMb) ?? 25
            maxPdfChars = try c.decodeIfPresent(Int.self, forKey: .maxPdfChars) ?? 400_000
        }
    }

    /// Promo banner card (admin-managed; `/config` sends enabled ones only).
    nonisolated struct Promo: Codable, Equatable, Sendable, Identifiable {
        var id: String
        var title: String
        var subtitle: String
        var cta: String
        /// "/tools/<slug>", "/pricing", "deftly://…" or https URL.
        var href: String
        /// Fluent emoji key (see `FluentEmojiKey`), e.g. "robot", "gem", "rocket".
        var emoji: String
        /// red | dark | lavender | mint | peach | sky | butter
        var tone: String

        init(id: String, title: String, subtitle: String, cta: String, href: String, emoji: String, tone: String) {
            self.id = id; self.title = title; self.subtitle = subtitle; self.cta = cta
            self.href = href; self.emoji = emoji; self.tone = tone
        }

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            title = try c.decodeIfPresent(String.self, forKey: .title) ?? ""
            id = try c.decodeIfPresent(String.self, forKey: .id) ?? title
            subtitle = try c.decodeIfPresent(String.self, forKey: .subtitle) ?? ""
            cta = try c.decodeIfPresent(String.self, forKey: .cta) ?? ""
            href = try c.decodeIfPresent(String.self, forKey: .href) ?? ""
            emoji = try c.decodeIfPresent(String.self, forKey: .emoji) ?? "sparkles"
            tone = try c.decodeIfPresent(String.self, forKey: .tone) ?? "red"
        }
    }

    /// Editable home copy (dashboard → Content).
    nonisolated struct Content: Codable, Equatable, Sendable {
        nonisolated struct FAQ: Codable, Equatable, Sendable, Hashable {
            var q: String
            var a: String
        }
        var heroEyebrow = ""
        var heroTitle = "Everyday tools, done deftly."
        var heroHighlight = ""
        var heroSubtitle = ""
        var ctaPrimary = "Scan"
        var ctaSecondary = ""
        /// e.g. "Hello, {name} 👋"
        var appGreeting = "Hello, {name} 👋"
        var faq: [FAQ] = []

        init() {}

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            let d = Content()
            heroEyebrow = try c.decodeIfPresent(String.self, forKey: .heroEyebrow) ?? d.heroEyebrow
            heroTitle = try c.decodeIfPresent(String.self, forKey: .heroTitle) ?? d.heroTitle
            heroHighlight = try c.decodeIfPresent(String.self, forKey: .heroHighlight) ?? d.heroHighlight
            heroSubtitle = try c.decodeIfPresent(String.self, forKey: .heroSubtitle) ?? d.heroSubtitle
            ctaPrimary = try c.decodeIfPresent(String.self, forKey: .ctaPrimary) ?? d.ctaPrimary
            ctaSecondary = try c.decodeIfPresent(String.self, forKey: .ctaSecondary) ?? d.ctaSecondary
            appGreeting = try c.decodeIfPresent(String.self, forKey: .appGreeting) ?? d.appGreeting
            faq = (try? c.decodeIfPresent([FAQ].self, forKey: .faq)) ?? []
        }

        /// "Hello, {name} 👋" → "Hello, Sara 👋"; without a name the placeholder and its comma go.
        static func greeting(_ template: String, name: String?) -> String {
            let t = template.isEmpty ? Content().appGreeting : template
            if let name, !name.isEmpty { return t.replacingOccurrences(of: "{name}", with: name) }
            var out = t.replacingOccurrences(of: ", {name}", with: "")
                .replacingOccurrences(of: " {name}", with: "")
                .replacingOccurrences(of: "{name}", with: "")
            while out.contains("  ") { out = out.replacingOccurrences(of: "  ", with: " ") }
            return out.trimmingCharacters(in: .whitespaces)
        }
    }

    /// A paid plan as configured on the server. Prices are display fallbacks; StoreKit prices win.
    nonisolated struct PaidPlan: Codable, Equatable, Sendable {
        var name: String
        var tagline: String
        var monthly: Double
        var yearly: Double
        var creditsPerMonth: Int
        var perks: [String]

        init(name: String, tagline: String, monthly: Double, yearly: Double, creditsPerMonth: Int, perks: [String]) {
            self.name = name; self.tagline = tagline; self.monthly = monthly; self.yearly = yearly
            self.creditsPerMonth = creditsPerMonth; self.perks = perks
        }

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            name = try c.decodeIfPresent(String.self, forKey: .name) ?? ""
            tagline = try c.decodeIfPresent(String.self, forKey: .tagline) ?? ""
            monthly = try c.decodeIfPresent(Double.self, forKey: .monthly) ?? 0
            yearly = try c.decodeIfPresent(Double.self, forKey: .yearly) ?? 0
            creditsPerMonth = try c.decodeIfPresent(Int.self, forKey: .creditsPerMonth) ?? 0
            perks = try c.decodeIfPresent([String].self, forKey: .perks) ?? []
        }
    }

    nonisolated struct Plans: Codable, Equatable, Sendable {
        /// Off until App Store products exist — buttons say "Coming soon".
        var purchasesEnabled = false
        var currency = "USD"
        var freePerks = ["All 6 tools, unlimited on your device", "No watermarks, no ads", "5 AI credits every day",
                         "Files stay on your device"]
        var plus = PaidPlan(name: "Plus", tagline: "For everyday AI help", monthly: 2.99, yearly: 19.99, creditsPerMonth: 500,
                            perks: ["500 AI credits a month", "Chat with long PDFs", "Recordings up to 2 hours", "Batch AI backgrounds"])
        var pro = PaidPlan(name: "Pro", tagline: "For work and small business", monthly: 6.99, yearly: 49.99, creditsPerMonth: 2000,
                           perks: ["2,000 AI credits a month", "Recordings up to 4 hours", "Priority processing",
                                   "Early access to new tools"])

        init() {}

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            let d = Plans()
            purchasesEnabled = try c.decodeIfPresent(Bool.self, forKey: .purchasesEnabled) ?? false
            currency = try c.decodeIfPresent(String.self, forKey: .currency) ?? d.currency
            freePerks = try c.decodeIfPresent([String].self, forKey: .freePerks) ?? d.freePerks
            plus = (try? c.decodeIfPresent(PaidPlan.self, forKey: .plus)) ?? d.plus
            pro = (try? c.decodeIfPresent(PaidPlan.self, forKey: .pro)) ?? d.pro
        }

        /// StoreKit product IDs (App Store Connect).
        static let productIDs: [String: (monthly: String, yearly: String)] = [
            "plus": ("deftly.plus.monthly", "deftly.plus.yearly"),
            "pro": ("deftly.pro.monthly", "deftly.pro.yearly"),
        ]
    }

    var tools: [String: ToolConfig] = [:]
    var promos: [Promo] = []
    var content = Content()
    var plans = Plans()
    var features = Features()
    var banner = Banner()
    var pcComingSoon = true
    var maintenance = false
    var limits = Limits()

    static let defaults = RemoteConfig()

    init() {}

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        tools = try c.decodeIfPresent([String: ToolConfig].self, forKey: .tools) ?? [:]
        promos = (try? c.decodeIfPresent([Promo].self, forKey: .promos)) ?? []
        content = (try? c.decodeIfPresent(Content.self, forKey: .content)) ?? Content()
        plans = (try? c.decodeIfPresent(Plans.self, forKey: .plans)) ?? Plans()
        features = try c.decodeIfPresent(Features.self, forKey: .features) ?? Features()
        banner = try c.decodeIfPresent(Banner.self, forKey: .banner) ?? Banner()
        pcComingSoon = try c.decodeIfPresent(Bool.self, forKey: .pcComingSoon) ?? true
        maintenance = try c.decodeIfPresent(Bool.self, forKey: .maintenance) ?? false
        limits = try c.decodeIfPresent(Limits.self, forKey: .limits) ?? Limits()
    }

    func isEnabled(_ tool: DeftlyTool) -> Bool {
        tools[tool.rawValue]?.enabled ?? true
    }

    func badge(for tool: DeftlyTool) -> String? {
        tools[tool.rawValue]?.badge
    }
}

// MARK: - Account

/// `GET /api/v1/me`. (No admin fields are used in the app — admin lives only on the web.)
nonisolated struct MeResponse: Codable, Sendable, Equatable {
    nonisolated struct Credits: Codable, Sendable, Equatable {
        var plan: String?
        var unlimited: Bool
        /// "day" or "month".
        var period: String
        var used: Int
        /// nil when unlimited.
        var limit: Int?
        var resetsAt: String?

        init(plan: String?, unlimited: Bool, period: String, used: Int, limit: Int?, resetsAt: String?) {
            self.plan = plan; self.unlimited = unlimited; self.period = period
            self.used = used; self.limit = limit; self.resetsAt = resetsAt
        }

        init(from decoder: any Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            plan = try c.decodeIfPresent(String.self, forKey: .plan)
            unlimited = try c.decodeIfPresent(Bool.self, forKey: .unlimited) ?? false
            period = try c.decodeIfPresent(String.self, forKey: .period) ?? "day"
            used = try c.decodeIfPresent(Int.self, forKey: .used) ?? 0
            limit = try c.decodeIfPresent(Int.self, forKey: .limit)
            resetsAt = try c.decodeIfPresent(String.self, forKey: .resetsAt)
        }

        /// AI credits left (nil = unlimited).
        var left: Int? {
            guard !unlimited, let limit else { return nil }
            return max(0, limit - used)
        }

        /// 0…1 share used (0 when unlimited).
        var fractionUsed: Double {
            guard !unlimited, let limit, limit > 0 else { return 0 }
            return min(1, Double(used) / Double(limit))
        }

        var resetDate: Date? {
            resetsAt.flatMap { ISO8601DateFormatter().date(from: $0) }
        }
    }

    var uid: String
    var email: String?
    var emailVerified: Bool?
    /// "free" | "plus" | "pro"
    var plan: String?
    var credits: Credits?
}

nonisolated struct OKResponse: Codable, Sendable {
    var ok: Bool
}

nonisolated struct DeviceRegistration: Codable, Sendable {
    var token: String
    var platform: String
    var locale: String
    var appVersion: String
}

nonisolated struct DeviceToken: Codable, Sendable {
    var token: String
}

// MARK: - AI

nonisolated struct ChatMessage: Codable, Sendable, Equatable, Identifiable {
    var id = UUID()
    var role: String
    var content: String

    nonisolated enum CodingKeys: String, CodingKey { case role, content }

    init(role: String, content: String) {
        self.role = role
        self.content = content
    }

    init(from decoder: any Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        role = try c.decode(String.self, forKey: .role)
        content = try c.decode(String.self, forKey: .content)
    }
}

nonisolated struct PDFChatRequest: Encodable, Sendable {
    var documentName: String
    var documentText: String
    var messages: [ChatMessage]
}

nonisolated struct OCRRequest: Encodable, Sendable {
    var image: String
    var mediaType: String
    var languages: [String]
}

nonisolated struct OCRResponse: Decodable, Sendable {
    var text: String
    var language: String?
}

nonisolated struct FormFieldDTO: Codable, Sendable, Equatable {
    var name: String
    var label: String?
    var type: String
    var options: [String]?
}

nonisolated struct FormFillRequest: Encodable, Sendable {
    var fields: [FormFieldDTO]
    var profile: [String: String]
}

/// A JSON scalar (form-fill values are strings or booleans).
nonisolated enum JSONValue: Codable, Equatable, Sendable {
    case string(String)
    case bool(Bool)
    case number(Double)
    case null

    init(from decoder: any Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() {
            self = .null
        } else if let b = try? c.decode(Bool.self) {
            self = .bool(b)
        } else if let n = try? c.decode(Double.self) {
            self = .number(n)
        } else if let s = try? c.decode(String.self) {
            self = .string(s)
        } else {
            self = .null
        }
    }

    func encode(to encoder: any Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .string(let s): try c.encode(s)
        case .bool(let b): try c.encode(b)
        case .number(let n): try c.encode(n)
        case .null: try c.encodeNil()
        }
    }

    var stringValue: String? {
        switch self {
        case .string(let s): s
        case .bool(let b): b ? "true" : "false"
        case .number(let n): n.rounded() == n ? String(Int(n)) : String(n)
        case .null: nil
        }
    }

    var boolValue: Bool? {
        switch self {
        case .bool(let b): b
        case .string(let s): ["true", "yes", "1", "on"].contains(s.lowercased())
        case .number(let n): n != 0
        case .null: nil
        }
    }
}

nonisolated struct FormFillResponse: Decodable, Sendable {
    var values: [String: JSONValue]
}

nonisolated struct TranscriptSegment: Codable, Sendable, Equatable, Hashable {
    var speaker: String?
    var start: Double
    var end: Double
    var text: String
}

nonisolated struct TranscriptionResponse: Codable, Sendable {
    var text: String
    var language: String?
    var durationSec: Double?
    var segments: [TranscriptSegment]?
}

nonisolated struct SummarizeRequest: Encodable, Sendable {
    var transcript: String
    var kind: String
    var segments: [TranscriptSegment]?
}

nonisolated struct ActionItem: Codable, Sendable, Equatable, Hashable {
    var task: String
    var owner: String?
    var due: String?
}

nonisolated struct SummaryResponse: Codable, Sendable, Equatable {
    var title: String?
    var summary: String
    var keyPoints: [String]?
    var actionItems: [ActionItem]?
    var language: String?
}

nonisolated struct GenerateBackgroundRequest: Encodable, Sendable {
    var prompt: String
    var style: String
    var size: String
}

nonisolated struct GenerateBackgroundResponse: Decodable, Sendable {
    var image: String
    var mediaType: String?
}

nonisolated struct BarcodeLookupResponse: Decodable, Sendable {
    nonisolated struct Product: Decodable, Sendable {
        var name: String?
        var brand: String?
        var imageUrl: String?
        var category: String?
    }
    nonisolated struct Offer: Decodable, Sendable, Hashable {
        var store: String
        var price: Double?
        var currency: String?
        var url: String?
    }
    nonisolated struct SearchLink: Decodable, Sendable, Hashable {
        var store: String
        var url: String
    }
    var code: String
    var format: String?
    var valid: Bool?
    var product: Product?
    var offers: [Offer]?
    var searchLinks: [SearchLink]?
}

// MARK: - Passkeys

nonisolated struct PasskeyLoginOptions: Decodable, Sendable {
    nonisolated struct Options: Decodable, Sendable {
        var challenge: String
        var rpId: String?
    }
    var challengeId: String
    var options: Options
}

nonisolated struct PasskeyRegistrationOptions: Decodable, Sendable {
    nonisolated struct RP: Decodable, Sendable { var id: String?; var name: String? }
    nonisolated struct User: Decodable, Sendable { var id: String; var name: String; var displayName: String? }
    var challenge: String
    var rp: RP
    var user: User
}

nonisolated struct CustomTokenResponse: Decodable, Sendable {
    var customToken: String
}

nonisolated struct PasskeyInfo: Decodable, Sendable, Identifiable, Hashable {
    var id: String
    var name: String
    var backedUp: Bool?
    var createdAt: String
    var lastUsedAt: String?
}

nonisolated struct PasskeyList: Decodable, Sendable {
    var passkeys: [PasskeyInfo]
}

/// base64url helpers (WebAuthn JSON).
nonisolated enum Base64URL {
    static func encode(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    static func decode(_ string: String) -> Data? {
        var s = string.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while s.count % 4 != 0 { s += "=" }
        return Data(base64Encoded: s)
    }
}
