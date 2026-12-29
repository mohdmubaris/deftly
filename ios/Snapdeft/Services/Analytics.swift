import Foundation

/// First-party, anonymous usage stats → `POST /api/v1/collect`.
/// No IDFA, no device identifiers, no account id: just an event type, a path or tool id, the
/// platform and a random session id that changes on every launch. Users can switch it off in
/// More › Preferences ("Share anonymous usage stats", default on).
@Observable
final class Analytics {
    static let shared = Analytics()

    nonisolated enum EventType: String, Sendable {
        case pageview, toolOpen = "tool_open", toolUse = "tool_use", aiUse = "ai_use"
    }

    static let enabledKey = "analytics.enabled"
    let sessionId = UUID().uuidString.lowercased()
    @ObservationIgnored private var isFirst = true

    var isEnabled: Bool {
        get { access(keyPath: \.isEnabled); return UserDefaults.standard.object(forKey: Self.enabledKey) as? Bool ?? true }
        set { withMutation(keyPath: \.isEnabled) { UserDefaults.standard.set(newValue, forKey: Self.enabledKey) } }
    }

    private init() {}

    func track(_ type: EventType, path: String? = nil, tool: SnapdeftTool? = nil, feature: String? = nil) {
        guard isEnabled else { return }
        let event = CollectRequest.Event(type: type.rawValue, path: path, tool: tool?.rawValue, feature: feature, newSession: isFirst ? true : nil)
        isFirst = false
        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
        let request = CollectRequest(sid: sessionId, events: [event], appVersion: version)
        Task.detached(priority: .background) {
            await Analytics.send(request)
        }
    }

    private nonisolated static func send(_ payload: CollectRequest) async {
        guard let body = try? JSONEncoder().encode(payload),
              let request = try? await APIClient.shared.makeRequest("POST", "api/v1/collect", auth: false, body: body, timeout: 10)
        else { return }
        _ = try? await URLSession.shared.data(for: request)
    }
}
