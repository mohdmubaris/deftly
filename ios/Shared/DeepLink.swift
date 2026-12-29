import Foundation

/// Routes understood by the app:
/// `snapdeft://tool/{id}[?preset=…]`, `snapdeft://library`, `snapdeft://settings`, `snapdeft://home`
/// and universal links `https://snapdeft.com/tools/{slug}`.
nonisolated enum DeepLink: Equatable, Sendable {
    case home
    case tool(SnapdeftTool, preset: String?)
    case library
    case settings

    init?(url: URL) {
        guard let scheme = url.scheme?.lowercased() else { return nil }
        let components = URLComponents(url: url, resolvingAgainstBaseURL: false)
        let preset = components?.queryItems?.first(where: { $0.name == "preset" })?.value

        if scheme == SnapdeftShared.urlScheme {
            // snapdeft://tool/scanner → host = "tool", path = "/scanner"
            let host = (url.host ?? "").lowercased()
            let parts = url.path.split(separator: "/").map { String($0).lowercased() }
            switch host {
            case "tool", "tools":
                guard let id = parts.first, let tool = SnapdeftTool(rawValue: id) ?? SnapdeftTool(webSlug: id) else { return nil }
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
            if let tool = SnapdeftTool(webSlug: parts[1]) ?? SnapdeftTool(rawValue: parts[1]) {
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
            return URL(string: "snapdeft://home")!
        case .library:
            return URL(string: "snapdeft://library")!
        case .settings:
            return URL(string: "snapdeft://settings")!
        case let .tool(tool, preset):
            var components = URLComponents()
            components.scheme = SnapdeftShared.urlScheme
            components.host = "tools"
            components.path = "/\(tool.rawValue)"
            if let preset {
                components.queryItems = [URLQueryItem(name: "preset", value: preset)]
            }
            return components.url ?? tool.deepLinkURL
        }
    }
}
