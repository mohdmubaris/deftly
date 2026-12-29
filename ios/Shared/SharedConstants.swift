import Foundation

/// Identifiers and keys shared by the app, the widget extension and the tests.
nonisolated enum SnapdeftShared {
    static let appGroupID = "group.com.snapdeft"

    /// Inbox the Share extension writes to ("Open in Snapdeft"); the app imports it on launch.
    static var shareInboxURL: URL? {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupID) else { return nil }
        let inbox = root.appending(path: "ShareInbox", directoryHint: .isDirectory)
        try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)
        return inbox
    }
    static let iCloudContainerID = "iCloud.com.snapdeft"
    static let urlScheme = "snapdeft"
    static let webHost = "snapdeft.web.app"

    /// UserDefaults shared through the App Group. Falls back to `.standard` when the group
    /// isn't provisioned (unsigned CI / simulator builds).
    static var defaults: UserDefaults {
        UserDefaults(suiteName: appGroupID) ?? .standard
    }

    nonisolated enum Keys {
        static let accent = "accent"
        static let accentCustom = "accentCustom"
        static let appearance = "appearance"
        static let pendingDeepLink = "snapdeft.pendingDeepLink"
        static let widgetSnapshot = "snapdeft.widgetSnapshot"
    }
}

extension Notification.Name {
    /// Posted on the main thread by `StopRecordingIntent` (Live Activity stop button).
    nonisolated static let snapdeftStopRecording = Notification.Name("com.snapdeft.stopRecording")
    /// Posted on the main thread by `OpenSnapdeftToolIntent`; `userInfo["url"]` is a String.
    nonisolated static let snapdeftOpenDeepLink = Notification.Name("com.snapdeft.openDeepLink")
}

/// Small summary the app writes for widgets (recents count + last few titles).
nonisolated struct WidgetSnapshot: Codable, Sendable, Equatable {
    var recentsCount: Int
    var recentTitles: [String]
    var updatedAt: Date

    static let empty = WidgetSnapshot(recentsCount: 0, recentTitles: [], updatedAt: .distantPast)

    static func load() -> WidgetSnapshot {
        guard let data = SnapdeftShared.defaults.data(forKey: SnapdeftShared.Keys.widgetSnapshot),
              let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else {
            return .empty
        }
        return snapshot
    }

    func save() {
        if let data = try? JSONEncoder().encode(self) {
            SnapdeftShared.defaults.set(data, forKey: SnapdeftShared.Keys.widgetSnapshot)
        }
    }
}
