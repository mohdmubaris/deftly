import AppIntents
import Foundation

/// "Compress for WhatsApp": opens the compressor with the 16 MB preset.
nonisolated struct CompressForWhatsAppIntent: AppIntent {
    static let title: LocalizedStringResource = "Compress for WhatsApp"
    static let openAppWhenRun: Bool = true

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        DeepLinkHandoff.send(DeepLink.tool(.compressor, preset: "whatsapp").url)
        return .result()
    }
}

/// "New to-do by voice" (opens Notes & To-do).
nonisolated struct NewTodoIntent: AppIntent {
    static let title: LocalizedStringResource = "Open my to-dos"
    static let openAppWhenRun: Bool = true

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        DeepLinkHandoff.send(SnapdeftTool.notes.deepLinkURL)
        return .result()
    }
}

nonisolated struct SnapdeftShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: OpenSnapdeftToolIntent(), phrases: [
            "Open \(\.$tool) in \(.applicationName)",
            "Start \(\.$tool) with \(.applicationName)",
        ], shortTitle: "Open tool", systemImageName: "square.grid.2x2")
        AppShortcut(intent: CompressForWhatsAppIntent(), phrases: [
            "Compress for WhatsApp with \(.applicationName)",
        ], shortTitle: "Compress for WhatsApp", systemImageName: "arrow.down.right.and.arrow.up.left")
        AppShortcut(intent: NewTodoIntent(), phrases: [
            "Show my to-dos in \(.applicationName)",
        ], shortTitle: "My to-dos", systemImageName: "checklist")
    }
}
