import CryptoKit
import Foundation

/// Values that must match the server exactly. Pinned by tests in `SnapdeftTests` and on the web.
nonisolated enum StoreAccount {
    /// The account id attached to App Store purchases. Equals `appAccountTokenFor(uid)` on the server.
    static func token(for uid: String) -> UUID {
        var b = Array(SHA256.hash(data: Data("snapdeft-app-account:\(uid)".utf8)).prefix(16))
        b[6] = (b[6] & 0x0F) | 0x50
        b[8] = (b[8] & 0x3F) | 0x80
        return UUID(uuid: (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13], b[14], b[15]))
    }
}

/// `POST /api/v1/collect`
nonisolated struct CollectRequest: Encodable, Sendable {
    nonisolated struct Event: Encodable, Sendable {
        /// pageview | tool_open | tool_use | ai_use | signup
        var type: String
        var path: String?
        var tool: String?
        var feature: String?
        /// First event since launch: counts a visit.
        var newSession: Bool?
    }
    /// Random id made at every launch.
    var sid: String
    var events: [Event]
    var platform = "ios"
    var appVersion: String?
}

nonisolated enum ServerDate {
    /// Server dates carry milliseconds ("2026-12-30T00:00:00.000Z").
    static func parse(_ text: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: text) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: text)
    }
}
