@preconcurrency import FirebaseMessaging
import UIKit
@preconcurrency import UserNotifications

/// APNs via Firebase Messaging. The FCM token is registered with `POST /api/v1/devices` while
/// signed in (server subscribes it to topics `all` and `ios`).
@Observable
final class PushService {
    static let shared = PushService()

    private(set) var authorization: UNAuthorizationStatus = .notDetermined
    @ObservationIgnored private var fcmToken: String?
    private static let registeredKey = "push.registeredToken"

    private init() {}

    func refreshStatus() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        authorization = settings.authorizationStatus
    }

    /// Asked in context (More › Notifications, or after the first finished task).
    @discardableResult
    func requestPermission() async -> Bool {
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        await refreshStatus()
        if granted { UIApplication.shared.registerForRemoteNotifications() }
        return granted
    }

    func didRegister(apnsToken: Data) {
        guard AuthService.shared.isConfigured else { return }
        Messaging.messaging().apnsToken = apnsToken
    }

    func didReceive(fcmToken token: String?) {
        fcmToken = token
        Task { await registerIfPossible() }
    }

    func registerIfPossible() async {
        let auth = AuthService.shared
        guard auth.isConfigured, auth.isSignedIn else { return }
        if fcmToken == nil { fcmToken = try? await Messaging.messaging().token() }
        guard let token = fcmToken else { return }
        if UserDefaults.standard.string(forKey: Self.registeredKey) == token { return }
        let body = DeviceRegistration(token: token, platform: "ios", locale: APIClient.languageCode,
                                      appVersion: APIClient.appVersion)
        if (try? await APIClient.shared.post(OKResponse.self, "api/v1/devices", body: body)) != nil {
            UserDefaults.standard.set(token, forKey: Self.registeredKey)
        }
    }

    func unregister() async {
        guard let token = UserDefaults.standard.string(forKey: Self.registeredKey) else { return }
        let data = try? JSONEncoder().encode(DeviceToken(token: token))
        _ = try? await APIClient.shared.delete(OKResponse.self, "api/v1/devices", jsonBody: data)
        forgetRegistration()
    }

    func forgetRegistration() {
        UserDefaults.standard.removeObject(forKey: Self.registeredKey)
    }
}

/// Notification + Messaging delegate. A separate nonisolated object so the conformances aren't
/// main-actor isolated (these callbacks can arrive on any thread).
nonisolated final class NotificationDelegate: NSObject, UNUserNotificationCenterDelegate, MessagingDelegate {
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound, .list])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let link = response.notification.request.content.userInfo["deeplink"] as? String
        if let link {
            Task { @MainActor in
                if let url = URL(string: link) { AppState.shared.open(url: url) }
            }
        }
        completionHandler()
    }

    func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        Task { @MainActor in PushService.shared.didReceive(fcmToken: fcmToken) }
    }
}

/// Local "task finished" notifications (only when Snapdeft isn't in front).
enum LocalNotifier {
    static func taskFinished(title: String, body: String, deeplink: URL? = nil) async {
        guard AppPreferences.taskNotificationsEnabled,
              UIApplication.shared.applicationState != .active else { return }
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else { return }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        if let deeplink { content.userInfo = ["deeplink": deeplink.absoluteString] }
        let request = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        try? await center.add(request)
    }
}
