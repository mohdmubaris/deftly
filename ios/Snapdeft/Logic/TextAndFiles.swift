import Foundation

/// Builds the `documentText` sent to `/ai/pdf-chat`: every page prefixed with `[Page N]`.
nonisolated enum PDFTextAssembler {
    static func assemble(pages: [String], maxChars: Int = Int.max) -> String {
        var parts: [String] = []
        for (index, text) in pages.enumerated() {
            let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
            parts.append("[Page \(index + 1)]\n\(body)")
        }
        let joined = parts.joined(separator: "\n\n")
        guard maxChars >= 0, joined.count > maxChars else { return joined }
        return String(joined.prefix(maxChars))
    }

    /// True when the assembled text was cut to fit the limit.
    static func isTruncated(pages: [String], maxChars: Int) -> Bool {
        assemble(pages: pages).count > maxChars
    }
}

/// Compressor targets.
nonisolated enum CompressionPreset: String, CaseIterable, Identifiable, Sendable {
    case whatsapp
    case email
    case small
    case custom

    var id: String { rawValue }

    var title: LocalizedStringResource {
        switch self {
        case .whatsapp: "Fit under 16 MB (WhatsApp)"
        case .email: "Email 25 MB"
        case .small: "Small"
        case .custom: "Custom size"
        }
    }

    var shortTitle: LocalizedStringResource {
        switch self {
        case .whatsapp: "WhatsApp"
        case .email: "Email"
        case .small: "Small"
        case .custom: "Custom"
        }
    }

    /// Target size in bytes. "Small" aims for ~30 % of the original (never below 150 KB).
    func targetBytes(originalBytes: Int64, customMegabytes: Double) -> Int64 {
        switch self {
        case .whatsapp: return 16_000_000
        case .email: return 25_000_000
        case .small: return max(originalBytes * 3 / 10, 150_000)
        case .custom: return max(ByteFormat.bytes(megabytes: customMegabytes), 50_000)
        }
    }

    /// Accepts deep-link presets like `snapdeft://tool/compressor?preset=whatsapp`.
    static func from(deepLinkValue value: String?) -> CompressionPreset? {
        guard let value = value?.lowercased() else { return nil }
        if value == "wa" { return .whatsapp }
        return CompressionPreset(rawValue: value)
    }
}

/// File-name helpers.
nonisolated enum FileNaming {
    /// Removes characters the Files app / iCloud Drive don't like; trims; caps length.
    static func sanitize(_ name: String, maxLength: Int = 80) -> String {
        let forbidden = Set("/\\:*?\"<>|")
        var cleaned = String(name.unicodeScalars.filter { !CharacterSet.controlCharacters.contains($0) }
            .map(Character.init))
        cleaned = String(cleaned.map { forbidden.contains($0) ? "-" : $0 })
        cleaned = cleaned.trimmingCharacters(in: .whitespacesAndNewlines)
        while cleaned.hasPrefix(".") { cleaned.removeFirst() }
        if cleaned.count > maxLength { cleaned = String(cleaned.prefix(maxLength)).trimmingCharacters(in: .whitespaces) }
        return cleaned.isEmpty ? "Untitled" : cleaned
    }

    /// "Scan 2026-12-09 at 21.30.15.pdf"
    static func timestamped(_ prefix: String, ext: String, date: Date = Date()) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.dateFormat = "yyyy-MM-dd 'at' HH.mm.ss"
        return "\(sanitize(prefix)) \(formatter.string(from: date)).\(ext)"
    }

    /// "Scan.pdf" → "Scan 2.pdf" → "Scan 3.pdf" … until it isn't in `existing`.
    static func unique(_ name: String, existing: Set<String>) -> String {
        guard existing.contains(name) else { return name }
        let ns = name as NSString
        let ext = ns.pathExtension
        let base = ns.deletingPathExtension
        var n = 2
        while true {
            let candidate = ext.isEmpty ? "\(base) \(n)" : "\(base) \(n).\(ext)"
            if !existing.contains(candidate) { return candidate }
            n += 1
        }
    }

    /// Replaces the extension: "photo.HEIC" + "jpg" → "photo.jpg".
    static func replacingExtension(_ name: String, with ext: String) -> String {
        let base = (name as NSString).deletingPathExtension
        return "\(base.isEmpty ? "Untitled" : base).\(ext)"
    }
}

/// `multipart/form-data` body builder.
nonisolated struct MultipartForm: Sendable {
    let boundary: String
    private(set) var body = Data()

    init(boundary: String = "Snapdeft-\(UUID().uuidString)") {
        self.boundary = boundary
    }

    var contentType: String { "multipart/form-data; boundary=\(boundary)" }

    mutating func addField(name: String, value: String) {
        body.append(Data("--\(boundary)\r\n".utf8))
        body.append(Data("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".utf8))
        body.append(Data("\(value)\r\n".utf8))
    }

    mutating func addFile(name: String, filename: String, mimeType: String, data: Data) {
        let safeName = filename.replacingOccurrences(of: "\"", with: "'")
        body.append(Data("--\(boundary)\r\n".utf8))
        body.append(Data("Content-Disposition: form-data; name=\"\(name)\"; filename=\"\(safeName)\"\r\n".utf8))
        body.append(Data("Content-Type: \(mimeType)\r\n\r\n".utf8))
        body.append(data)
        body.append(Data("\r\n".utf8))
    }

    func finalized() -> Data {
        var out = body
        out.append(Data("--\(boundary)--\r\n".utf8))
        return out
    }
}
