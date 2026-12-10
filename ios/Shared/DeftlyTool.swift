import Foundation

/// The six Deftly tools. Raw values are the ids shared with the web app, Android and the API.
nonisolated enum DeftlyTool: String, CaseIterable, Identifiable, Codable, Sendable, Hashable {
    case scanner
    case qr
    case background
    case compressor
    case recorder
    case converter

    var id: String { rawValue }

    /// Web slug, used for universal links `https://deftly.app/tools/{slug}`.
    var webSlug: String {
        switch self {
        case .scanner: "pdf-scanner"
        case .qr: "qr-barcode"
        case .background: "background-remover"
        case .compressor: "compressor"
        case .recorder: "voice-recorder"
        case .converter: "image-converter"
        }
    }

    init?(webSlug: String) {
        guard let match = DeftlyTool.allCases.first(where: { $0.webSlug == webSlug }) else { return nil }
        self = match
    }

    var title: LocalizedStringResource {
        switch self {
        case .scanner: "Scan & PDF"
        case .qr: "QR & Barcode"
        case .background: "Background Remover"
        case .compressor: "Compressor"
        case .recorder: "Voice Recorder"
        case .converter: "Image Converter"
        }
    }

    var shortTitle: LocalizedStringResource {
        switch self {
        case .scanner: "Scan"
        case .qr: "QR"
        case .background: "Cut-out"
        case .compressor: "Compress"
        case .recorder: "Record"
        case .converter: "Convert"
        }
    }

    var subtitle: LocalizedStringResource {
        switch self {
        case .scanner: "Scan, sign, OCR and chat with PDFs"
        case .qr: "Scan, create and price-check codes"
        case .background: "Lift subjects and make product shots"
        case .compressor: "Shrink videos, photos and PDFs"
        case .recorder: "Record, transcribe and summarise"
        case .converter: "HEIC, PNG, JPEG and resize presets"
        }
    }

    var symbol: String {
        switch self {
        case .scanner: "doc.viewfinder"
        case .qr: "qrcode.viewfinder"
        case .background: "person.crop.rectangle"
        case .compressor: "arrow.down.right.and.arrow.up.left"
        case .recorder: "waveform"
        case .converter: "photo.on.rectangle.angled"
        }
    }

    /// Folder (inside Documents or iCloud Drive › Deftly) where this tool saves files.
    var folderName: String {
        switch self {
        case .scanner: "Scans"
        case .qr: "Codes"
        case .background: "Cut-outs"
        case .compressor: "Compressed"
        case .recorder: "Recordings"
        case .converter: "Converted"
        }
    }

    /// Pastel card colour (DESIGN.md v2), light / dark.
    var pastelHex: (light: UInt32, dark: UInt32) {
        switch self {
        case .scanner: (0xECE6FF, 0x2A2440)
        case .qr: (0xDDF5E6, 0x1D3328)
        case .background: (0xFFE6D8, 0x3A271D)
        case .compressor: (0xFFF2C7, 0x3A321A)
        case .recorder: (0xDDEBFF, 0x1B2A40)
        case .converter: (0xFFE1E6, 0x3D1F25)
        }
    }

    /// Bundled Fluent Emoji 3D asset name (see scripts/fetch-emoji.sh).
    var emojiAsset: String {
        switch self {
        case .scanner: "Emoji/page"
        case .qr: "Emoji/phone"
        case .background: "Emoji/scissors"
        case .compressor: "Emoji/clamp"
        case .recorder: "Emoji/mic"
        case .converter: "Emoji/camera"
        }
    }

    /// Plain emoji fallback when the 3D asset isn't bundled.
    var emoji: String {
        switch self {
        case .scanner: "📄"
        case .qr: "📱"
        case .background: "✂️"
        case .compressor: "🗜️"
        case .recorder: "🎙️"
        case .converter: "📸"
        }
    }

    var deepLinkURL: URL {
        URL(string: "\(DeftlyShared.urlScheme)://tool/\(rawValue)")!
    }
}
