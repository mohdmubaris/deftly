import Foundation
@preconcurrency import UserNotifications

nonisolated struct BoardReminder: Codable, Sendable {
    var id: String
    var board: String
    /// The board's name.
    var name: String
    var title: String
    /// Milliseconds since 1970.
    var at: Double
}

nonisolated struct BoardReminderList: Codable, Sendable {
    var reminders: [BoardReminder]
}

/// Reminders set on boards (`GET /api/v1/reminders`), kept as local notifications so they ring
/// even when Snapdeft is closed or the phone is offline.
enum BoardReminders {
    private static let prefix = "snapdeft.board."

    static func sync(mayAsk: Bool) async {
        guard AuthService.shared.isConfigured else { return }
        guard AuthService.shared.isSignedIn else { await clear(); return }
        guard let list = try? await APIClient.shared.get(BoardReminderList.self, "api/v1/reminders", auth: true) else { return }
        let now = Date()
        // iOS keeps 64 at most for the whole app; to-dos need some of them.
        let next = list.reminders.filter { Date(timeIntervalSince1970: $0.at / 1000) > now }.prefix(40)
        await clear()
        guard !next.isEmpty else { return }
        let center = UNUserNotificationCenter.current()
        if mayAsk { guard await TodoReminders.requestPermissionIfNeeded() else { return } }
        for r in next {
            let content = UNMutableNotificationContent()
            content.title = r.title
            content.body = r.name
            content.sound = TodoReminders.notificationSound
            let link = APIClient.shared.webURL("boards").appending(queryItems: [URLQueryItem(name: "b", value: r.board)])
            content.userInfo = ["deeplink": link.absoluteString]
            let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second],
                                                        from: Date(timeIntervalSince1970: r.at / 1000))
            try? await center.add(UNNotificationRequest(identifier: prefix + r.id, content: content,
                                                        trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)))
        }
    }

    private static func clear() async {
        let center = UNUserNotificationCenter.current()
        let ids = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix(prefix) }
        center.removePendingNotificationRequests(withIdentifiers: ids)
    }
}
