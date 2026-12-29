import Foundation

/// The Snapdeft tools. Raw values are the ids shared with the web app, Android and the API.
nonisolated enum SnapdeftTool: String, CaseIterable, Identifiable, Codable, Sendable, Hashable {
    case scanner
    case qr
    case background
    case compressor
    case recorder
    case converter
    case notes
    case pdfEditor = "pdf-editor"

    var id: String { rawValue }

    /// Web slug, used for universal links `https://snapdeft.com/tools/{slug}`.
    var webSlug: String {
        switch self {
        case .scanner: "pdf-scanner"
        case .qr: "qr-barcode"
        case .background: "background-remover"
        case .compressor: "compressor"
        case .recorder: "voice-recorder"
        case .converter: "image-converter"
        case .notes: "notes"
        case .pdfEditor: "pdf-editor"
        }
    }

    init?(webSlug: String) {
        guard let match = SnapdeftTool.allCases.first(where: { $0.webSlug == webSlug }) else { return nil }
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
        case .notes: "Notes & To-do"
        case .pdfEditor: "PDF Studio"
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
        case .notes: "Notes"
        case .pdfEditor: "PDF Studio"
        }
    }

    var subtitle: LocalizedStringResource {
        switch self {
        case .scanner: "Scan, sign, OCR and chat with PDFs"
        case .qr: "Scan, create and price-check codes"
        case .background: "Lift subjects and make product shots"
        case .compressor: "Shrink videos, photos and PDFs"
        case .recorder: "Record, transcribe and summarise"
        case .converter: "HEIC, WebP, PNG, PDF and resize presets"
        case .notes: "Notes, checklists and voice to-dos"
        case .pdfEditor: "Draw, sign, fill and arrange PDFs"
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
        case .notes: "checklist"
        case .pdfEditor: "pencil.and.outline"
        }
    }

    /// Folder (inside Documents or iCloud Drive › Snapdeft) where this tool saves files.
    var folderName: String {
        switch self {
        case .scanner: "Scans"
        case .qr: "Codes"
        case .background: "Cut-outs"
        case .compressor: "Compressed"
        case .recorder: "Recordings"
        case .converter: "Converted"
        case .notes: "Notes"
        case .pdfEditor: "PDFs"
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
        case .notes: (0xFFF4D6, 0x3A3220)
        case .pdfEditor: (0xE3F1FF, 0x1C2C3D)
        }
    }

    /// Design v3 tool colour: flat solid tile behind a white line icon.
    var tileHex: UInt32 {
        switch self {
        case .scanner: 0xC8283A
        case .qr: 0x2357D6
        case .background: 0x7442D8
        case .compressor: 0x0E7F74
        case .recorder: 0xC4470F
        case .converter: 0x0B6F94
        case .pdfEditor: 0xB8306F
        case .notes: 0x8A6200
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
        case .notes: "Emoji/memo"
        case .pdfEditor: "Emoji/pencil"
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
        case .notes: "📝"
        case .pdfEditor: "✏️"
        }
    }

    var deepLinkURL: URL {
        URL(string: "\(SnapdeftShared.urlScheme)://tools/\(rawValue)")!
    }
}
