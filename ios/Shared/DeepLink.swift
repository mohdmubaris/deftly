import Foundation

/// Routes understood by the app:
/// `deftly://tool/{id}[?preset=…]`, `deftly://library`, `deftly://settings`, `deftly://home`
/// and universal links `https://deftly.app/tools/{slug}`.
nonisolated enum DeepLink: Equatable, Sendable {
    case home
    case tool(DeftlyTool, preset: String?)
    case library
    case settings

    init?(url: URL) {
        guard let scheme = url.scheme?.lowercased() else { return nil }
        let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        let preset = components?.queryItems?.first(where: { $0.name == "preset" })?.value

        if scheme == DeftlyShared.urlScheme {
            // deftly://tool/scanner → host = "tool", path = "/scanner"
            let host = (url.host ??").lowercased()
            let parts = url.path.split(separator: "/").map { String($0).lowercased() }
            switch host {
            case "tool", "tools":
                guard let id = parts.first, let tool = DeftlyTool(rawValue: id) ?? DeftlyTool(webSlug: id) else { return nil }
                self = .tool(tool, preset: preset)
            case "library":
                self = .library
            case "settings", "more":
                self = .settings
            case "home", "":
                self = .home
            default:
                return nil
            }
            return
        }

        if scheme == "https" || scheme == "http" {
            let parts = url.path.split(separator: "/").map { String($0).lowercased() }
            guard parts.count >= 2, parts[0] == "tools" else { return nil }
            if let tool = DeftlyTool(webSlug: parts[1]) ?? DeftlyTool(rawValue: parts[1]) {
                self = .tool(tool, preset: preset)
                return
            }
            return nil
        }
        return nil
    }

    init?(string: String) {
        guard let url = URL(string: string.trimmingCharacters(in: .whitespacesAndNewlines)) else { return nil }
        self.init(url: url)
    }

    var url: URL {
        switch self {
        case .home:
            return URL(string: "deftly://home")!
        case .library:
            return URL(string: "deftly://library")!
        case .settings:
            return URL(string: "deftly://settings")!
        case let .tool(tool, preset):
            var components = URLComponents()
            components.scheme = DeftlyShared.urlScheme
            components.host = "tools"
            components.path = "/\(tool.rawValue)"
            if let preset {
                components.queryItems = [URLQueryItem(name: "preset", value: preset)]
            }
            return components.url ?? tool.deepLinkURL
        }
    }
}
