import Foundation

/// Fluent 3D emoji keys shared with the website (`web/src/lib/emoji.ts`). The PNGs are bundled
/// as `Emoji/<key>` in the asset catalog by `scripts/fetch-emoji.sh`; when an image is missing the
/// UI falls back to the system emoji glyph.
nonisolated enum FluentEmojiKey: String, CaseIterable, Sendable {
    case page, phone, scissors, clamp, mic, camera, sparkles, wave, party, lock
    case gem, rocket, robot, cool, starstruck, shield, laptop, sweat, crown
    /// App-only extras (Notes, PDF Studio).
    case memo, pencil

    var assetName: String { "Emoji/\(rawValue)" }

    var glyph: String {
        switch self {
        case .page: "📄"
        case .phone: "📱"
        case .scissors: "✂️"
        case .clamp: "🗜️"
        case .mic: "🎙️"
        case .camera: "📸"
        case .sparkles: "✨"
        case .wave: "👋"
        case .party: "🎉"
        case .lock: "🔒"
        case .gem: "💎"
        case .rocket: "🚀"
        case .robot: "🤖"
        case .cool: "😎"
        case .starstruck: "🤩"
        case .shield: "🛡️"
        case .laptop: "💻"
        case .sweat: "😅"
        case .crown: "👑"
        case .memo: "📝"
        case .pencil: "✏️"
        }
    }

    /// Resolves a config key; unknown keys fall back to sparkles.
    static func resolve(_ key: String?) -> FluentEmojiKey {
        key.flatMap { FluentEmojiKey(rawValue: $0.lowercased()) } ?? .sparkles
    }
}
