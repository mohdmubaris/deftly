@preconcurrency import AVFoundation
import AudioToolbox
import Foundation
import SwiftData
@preconcurrency import UserNotifications

/// Local reminders for to-dos (one UNNotificationRequest per to-do with a due date) and an
/// optional daily digest. Uses the user's chosen bundled tone.
enum TodoReminders {
    static let soundKey = "notes.reminderSound"
    static let dailyEnabledKey = "notes.dailyEnabled"
    static let dailyHourKey = "notes.dailyHour"
    static let dailyMinuteKey = "notes.dailyMinute"
    static let dailyWeekdaysKey = "notes.dailyWeekdays"
    private static let dailyPrefix = "snapdeft.daily."
    private static let todoPrefix = "snapdeft.todo."

    static var sound: ReminderSound {
        get { ReminderSound(rawValue: UserDefaults.standard.string(forKey: soundKey) ?? "") ?? .chime }
        set { UserDefaults.standard.set(newValue.rawValue, forKey: soundKey) }
    }

    static var notificationSound: UNNotificationSound {
        if let file = sound.fileName { return UNNotificationSound(named: UNNotificationSoundName(file)) }
        return .default
    }

    static func requestPermissionIfNeeded() async -> Bool {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        case .notDetermined: return (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        default: return false
        }
    }

    static func schedule(_ todo: TodoItem) async {
        let center = UNUserNotificationCenter.current()
        let id = todoPrefix + todo.id.uuidString
        center.removePendingNotificationRequests(withIdentifiers: [id])
        guard todo.remind, !todo.done, let due = todo.due, due > Date() else { return }
        guard await requestPermissionIfNeeded() else { return }
        let content = UNMutableNotificationContent()
        content.title = todo.title
        content.body = todo.notes.isEmpty ? String(localized: "To-do due now") : todo.notes
        content.sound = notificationSound
        content.userInfo = ["deeplink": SnapdeftTool.notes.deepLinkURL.absoluteString]
        let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: due)
        let request = UNNotificationRequest(identifier: id, content: content,
                                            trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: false))
        try? await center.add(request)
    }

    static func cancel(_ todo: TodoItem) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [todoPrefix + todo.id.uuidString])
    }

    /// Re-schedules every open to-do (after a sound change or widget toggles).
    static func resyncAll() async {
        let context = ModelContext(NotesStore.container)
        let todos = (try? context.fetch(FetchDescriptor<TodoItem>())) ?? []
        for todo in todos {
            if todo.done { cancel(todo) } else { await schedule(todo) }
        }
        await scheduleDaily()
        SnapdeftShared.defaults.set(false, forKey: "notes.needsReminderSync")
    }

    /// Daily digest at the chosen time on the chosen weekdays (one repeating trigger per weekday).
    static func scheduleDaily() async {
        let center = UNUserNotificationCenter.current()
        let ids = (1...7).map { dailyPrefix + String($0) }
        center.removePendingNotificationRequests(withIdentifiers: ids)
        let defaults = UserDefaults.standard
        guard defaults.bool(forKey: dailyEnabledKey), await requestPermissionIfNeeded() else { return }
        let hour = defaults.object(forKey: dailyHourKey) as? Int ?? 8
        let minute = defaults.object(forKey: dailyMinuteKey) as? Int ?? 30
        let weekdays = (defaults.array(forKey: dailyWeekdaysKey) as? [Int]) ?? [2, 3, 4, 5, 6]
        for weekday in weekdays {
            let content = UNMutableNotificationContent()
            content.title = String(localized: "Your to-dos for today")
            content.body = String(localized: "Open Snapdeft to see what's next.")
            content.sound = notificationSound
            content.userInfo = ["deeplink": SnapdeftTool.notes.deepLinkURL.absoluteString]
            var parts = DateComponents()
            parts.weekday = weekday
            parts.hour = hour
            parts.minute = minute
            let request = UNNotificationRequest(identifier: dailyPrefix + String(weekday), content: content,
                                                trigger: UNCalendarNotificationTrigger(dateMatching: parts, repeats: true))
            try? await center.add(request)
        }
    }
}

/// Plays a bundled tone for the sound picker preview.
@Observable
final class TonePreview {
    static let shared = TonePreview()
    @ObservationIgnored private var player: AVAudioPlayer?
    private init() {}

    func play(_ sound: ReminderSound) {
        guard let file = sound.fileName,
              let url = Bundle.main.url(forResource: (file as NSString).deletingPathExtension, withExtension: "caf") else {
            AudioServicesPlaySystemSound(1007)
            return
        }
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        player = try? AVAudioPlayer(contentsOf: url)
        player?.play()
    }
}
