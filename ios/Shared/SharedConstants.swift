import Foundation

/// Identifiers and keys shared by the app, the widget extension and the tests.
nonisolated enum DeftlyShared {
    static let appGroupID = "group.app.deftly"

    /// Inbox the Share extension writes to ("Open in Deftly"); the app imports it on launch.
    static var shareInboxURL: URL? {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupID) else { return nil }
        let inbox = root.appending(path: "ShareInbox", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
        return inbox
    }
    static let iCloudContainerID = "iCloud.app.deftly"
    static let urlScheme = "deftly"
    static let webHost = "deftly.app"

    /// UserDefaults shared through the App Group. Falls back to `.standard` when the group
    /// isn't provisioned (unsigned CI / simulator builds).
    static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroupID) ?? .standard
    }

    nonisolated enum Keys {
        static let accent = "accent"
        static let accentCustom = "accentCustom"
        static let appearance = "appearance"
        static let pendingDeepLink = "deftly.pendingDeepLink"
        static let widgetSnapshot = "deftly.widgetSnapshot"
    }
}

extension Notification.Name {
    /// Posted on the main thread by `StopRecordingIntent` (Live Activity stop button).
    nonisolated static let deftlyStopRecording = Notification.Name("app.deftly.stopRecording")
    /// Posted on the main thread by `OpenDeftlyToolIntent`; `userInfo["url"]` is a String.
    nonisolated static let deftlyOpenDeepLink = Notification.Name("app.deftly.openDeepLink")
}

/// Small summary the app writes for widgets (recents count + last few titles).
nonisolated struct WidgetSnapshot: Codable, Sendable, Equatable {
    var recentsCount: Int
    var recentTitles: [String]
    var updatedAt: Date

    static let empty = WidgetSnapshot(recentsCount: 0, recentTitles: [], updatedAt: .distantPast)

    static func load() -> WidgetSnapshot {
        guard let data = DeftlyShared.defaults.data(forKey: DeftlyShared.Keys.widgetSnapshot),
              let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else {
            return .empty
        }
        return snapshot
    }

    func save() {
        if let data = try? JSONEncoder().encode(self) {
            DeftlyShared.defaults.set(data, forKey: DeftlyShared.Keys.widgetSnapshot)
        }
    }
}
