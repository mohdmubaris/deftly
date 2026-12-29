import AppIntents
import Foundation

// Intents compiled into BOTH the app and the widget extension.
// - `OpenSnapdeftToolIntent` opens the app (openAppWhenRun) and hands over a deep link.
//   Used by Control Center controls, widgets and App Shortcuts.
// - `StopRecordingIntent` is a LiveActivityIntent: the system runs it in the app process.

/// App Intents–facing mirror of `SnapdeftTool`.
nonisolated enum SnapdeftToolOption: String, AppEnum, CaseIterable {
    case scanner, qr, background, compressor, recorder, converter, notes
    case pdfEditor = "pdf-editor"

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Snapdeft tool"

    static let caseDisplayRepresentations: [SnapdeftToolOption: DisplayRepresentation] = [
        .scanner: DisplayRepresentation(title: "Scan & PDF", image: .init(systemName: "doc.viewfinder")),
        .qr: DisplayRepresentation(title: "QR & Barcode", image: .init(systemName: "qrcode.viewfinder")),
        .background: DisplayRepresentation(title: "Background Remover", image: .init(systemName: "person.crop.rectangle")),
        .compressor: DisplayRepresentation(title: "Compressor", image: .init(systemName: "arrow.down.right.and.arrow.up.left")),
        .recorder: DisplayRepresentation(title: "Voice Recorder", image: .init(systemName: "waveform")),
        .converter: DisplayRepresentation(title: "Image Converter", image: .init(systemName: "photo.on.rectangle.angled")),
        .notes: DisplayRepresentation(title: "Notes & To-do", image: .init(systemName: "checklist")),
        .pdfEditor: DisplayRepresentation(title: "PDF Studio", image: .init(systemName: "pencil.and.outline")),
    ]

    var tool: SnapdeftTool { SnapdeftTool(rawValue: rawValue) ?? .scanner }
}

/// Hands a deep link to the app: stored in the App Group (picked up when the app becomes
/// active) and posted in-process (picked up immediately when the app is already running).
nonisolated enum DeepLinkHandoff {
    static func send(_ url: URL) {
        SnapdeftShared.defaults.set(url.absoluteString, forKey: SnapdeftShared.Keys.pendingDeepLink)
        NotificationCenter.default.post(name: .snapdeftOpenDeepLink, object: nil, userInfo: ["url": url.absoluteString])
    }

    /// Returns and clears the pending deep link, if any.
    static func takePending() -> URL? {
        let defaults = SnapdeftShared.defaults
        guard let string = defaults.string(forKey: SnapdeftShared.Keys.pendingDeepLink) else { return nil }
        defaults.removeObject(forKey: SnapdeftShared.Keys.pendingDeepLink)
        return URL(string: string)
    }
}

nonisolated struct OpenSnapdeftToolIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Snapdeft tool"
    static let openAppWhenRun: Bool = true

    @Parameter(title: "Tool")
    var tool: SnapdeftToolOption

    @Parameter(title: "Preset")
    var preset: String?

    init() {}

    init(tool: SnapdeftToolOption, preset: String? = nil) {
        self.tool = tool
        self.preset = preset
    }

    @MainActor
    func perform() async throws -> some IntentResult {
        DeepLinkHandoff.send(DeepLink.tool(tool.tool, preset: preset).url)
        return .result()
    }
}

nonisolated struct StopRecordingIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Stop recording"
    static let isDiscoverable: Bool = false

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        NotificationCenter.default.post(name: .snapdeftStopRecording, object: nil)
        return .result()
    }
}
