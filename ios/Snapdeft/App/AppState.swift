import SwiftUI
import UniformTypeIdentifiers

enum AppTab: Hashable {
    case home, tools, library, more, search
}

/// Navigation destinations pushed on the tab stacks.
enum Route: Hashable {
    case tool(SnapdeftTool)
    case plans
    case permissions
}

struct Toast: Identifiable, Equatable {
    let id = UUID()
    var text: String
    var symbol: String = "checkmark.circle.fill"
    var isError = false
}

/// App-wide UI state: tab selection, navigation paths, deep links, toasts, sheets.
@Observable
final class AppState {
    static let shared = AppState()

    var selectedTab: AppTab = .home
    var homePath: [Route] = []
    var toolsPath: [Route] = []
    var libraryPath: [Route] = []
    var morePath: [Route] = []

    /// Presets handed to a tool by a deep link (e.g. `?preset=whatsapp`); the tool consumes it.
    var toolPresets: [SnapdeftTool: String] = [:]
    var toast: Toast?
    /// Documents opened from Files / Share sheet, waiting for a tool to pick them up.
    var pendingDocuments: [SnapdeftTool: URL] = [:]
    /// Files Snapdeft only previews (Word documents) — shown with Quick Look.
    var previewURL: URL?
    /// Sign-in sheet (AI features prompt to sign in).
    var showSignIn = false
    /// Plans / paywall sheet.
    var showPaywall = false

    private init() {}

    func open(_ link: DeepLink) {
        switch link {
        case .home:
            selectedTab = .home
        case .library:
            selectedTab = .library
        case .settings:
            selectedTab = .more
        case let .tool(tool, preset):
            if let preset { toolPresets[tool] = preset }
            selectedTab = .tools
            toolsPath = [.tool(tool)]
        }
    }

    @discardableResult
    func open(url: URL) -> Bool {
        guard let link = DeepLink(url: url) else { return false }
        open(link)
        return true
    }

    /// Opens a dashboard `href`: "/tools/<slug>", "/pricing", "snapdeft://…" or an https URL.
    func open(href: String) {
        let trimmed = href.trimmingCharacters(in: .whitespaces)
        guard !trimmed.isEmpty else { return }
        let lower = trimmed.lowercased()
        if lower == "/pricing" || lower.hasPrefix("/pricing") || lower == "snapdeft://pricing" || lower == "snapdeft://plans" {
            showPaywall = true
            return
        }
        if trimmed.hasPrefix("/") {
            let web = APIClient.shared.webURL(String(trimmed.dropFirst()))
            if DeepLink(url: web) != nil { _ = open(url: web) } else { UIApplication.shared.open(web) }
            return
        }
        guard let url = URL(string: trimmed) else { return }
        if open(url: url) { return }
        if url.scheme == "https" { UIApplication.shared.open(url) }
    }

    /// A file opened in Snapdeft ("Open in", Files, Share extension): PDFs → PDF Studio,
    /// images → Converter, everything else → Quick Look preview.
    func openDocument(_ url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let copy = try? TempFiles.importCopy(of: url) else { return }
        let type = UTType(filenameExtension: copy.pathExtension) ?? .data
        let tool: SnapdeftTool?
        if type.conforms(to: .pdf) { tool = .pdfEditor }
        else if type.conforms(to: .image) { tool = .converter }
        else if type.conforms(to: .movie) { tool = .compressor }
        else { tool = nil }
        guard let tool else {
            previewURL = copy
            return
        }
        pendingDocuments[tool] = copy
        selectedTab = .tools
        toolsPath = [.tool(tool)]
    }

    func takeDocument(for tool: SnapdeftTool) -> URL? {
        pendingDocuments.removeValue(forKey: tool)
    }

    /// Files the Share extension dropped into the App Group inbox.
    func importShareInbox() {
        guard let inbox = SnapdeftShared.shareInboxURL,
              let files = try? FileManager.default.contentsOfDirectory(at: inbox, includingPropertiesForKeys: nil),
              !files.isEmpty else { return }
        for file in files.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
            openDocument(file)
            try? FileManager.default.removeItem(at: file)
        }
    }

    func takePreset(for tool: SnapdeftTool) -> String? {
        toolPresets.removeValue(forKey: tool)
    }

    func showToast(_ text: String, symbol: String = "checkmark.circle.fill", isError: Bool = false) {
        let toast = Toast(text: text, symbol: symbol, isError: isError)
        withAnimation(.bouncy) { self.toast = toast }
        if isError { HapticBus.shared.failed() }
        Task {
            try? await Task.sleep(for: .seconds(3))
            if self.toast?.id == toast.id {
                withAnimation(.smooth) { self.toast = nil }
            }
        }
    }

    /// friendly error toast.
    func showError(_ error: Error) {
        if error is CancellationError { return }
        if let apiError = error as? SnapdeftAPIError, apiError.isUnauthorized {
            showSignIn = true
            return
        }
        if let apiError = error as? SnapdeftAPIError, apiError.isRateLimited {
            showToast(String(localized: "You're out of AI credits for now."), symbol: "sparkle", isError: true)
            showPaywall = true
            return
        }
        showToast(error.localizedDescription, symbol: "exclamationmark.triangle.fill", isError: true)
    }

    /// Gate for AI actions: signed in + feature on. Returns false (and prompts) otherwise.
    func ensureAIAvailable(_ featureOn: Bool) -> Bool {
        guard featureOn else {
            showToast(String(localized: "This AI feature is switched off right now."), symbol: "sparkle", isError: true)
            return false
        }
        guard AuthService.shared.isSignedIn else {
            showSignIn = true
            return false
        }
        return true
    }
}
