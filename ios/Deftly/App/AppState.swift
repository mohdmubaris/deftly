import SwiftUI

enum AppTab: Hashable {
    case home, tools, library, more, search
}

/// Navigation destinations pushed on the tab stacks.
enum Route: Hashable {
    case tool(DeftlyTool)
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
    var toolPresets: [DeftlyTool: String] = [:]
    var toast: Toast?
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

    func takePreset(for tool: DeftlyTool) -> String? {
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

    /// 😅 friendly error toast.
    func showError(_ error: Error) {
        if error is CancellationError { return }
        if let apiError = error as? DeftlyAPIError, apiError.isUnauthorized {
            showSignIn = true
            return
        }
        if let apiError = error as? DeftlyAPIError, apiError.isRateLimited {
            showToast(String(localized: "😅 You're out of AI credits for now."), symbol: "sparkle", isError: true)
            showPaywall = true
            return
        }
        showToast("😅 " + error.localizedDescription, symbol: "exclamationmark.triangle.fill", isError: true)
    }

    /// Gate for AI actions: signed in + feature on. Returns false (and prompts) otherwise.
    func ensureAIAvailable(_ featureOn: Bool) -> Bool {
        guard featureOn else {
            showToast(String(localized: "😅 This AI feature is switched off right now."), symbol: "sparkle", isError: true)
            return false
        }
        guard AuthService.shared.isSignedIn else {
            showSignIn = true
            return false
        }
        return true
    }
}
