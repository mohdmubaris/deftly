@preconcurrency import FirebaseMessaging
import SwiftData
import SwiftUI
import UserNotifications

@main
struct SnapdeftApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var appState = AppState.shared
    @State private var theme = ThemeStore.shared
    @State private var auth = AuthService.shared
    @State private var config = RemoteConfigService.shared
    @State private var storage = StorageService.shared
    @State private var purchases = PurchaseService.shared
    @State private var recorder = RecorderEngine.shared
    @State private var compression = CompressionQueue.shared
    @State private var profile = ProfileStore.shared

    var body: some Scene {
        WindowGroup {
            RootView(appState: appState)
                .environment(appState)
                .environment(theme)
                .environment(auth)
                .environment(config)
                .environment(storage)
                .environment(purchases)
                .environment(recorder)
                .environment(compression)
                .environment(profile)
                .modelContainer(LibraryStore.shared.container)
                .onOpenURL { url in
                    if url.isFileURL { appState.openDocument(url); return }
                    if auth.handle(url: url) { return }
                    if url.host() == "share-inbox" { appState.importShareInbox(); return }
                    appState.open(url: url)
                }
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    private let notificationDelegate = NotificationDelegate()

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        AuthService.shared.configureIfPossible()
        UNUserNotificationCenter.current().delegate = notificationDelegate
        if AuthService.shared.isConfigured {
            Messaging.messaging().delegate = notificationDelegate
        }
        PurchaseService.shared.start()
        LiveActivityManager.shared.cleanUpStale()
        Task {
            await PushService.shared.refreshStatus()
            if PushService.shared.authorization == .authorized {
                application.registerForRemoteNotifications()
            }
        }
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        PushService.shared.didRegister(apnsToken: deviceToken)
    }

    /// A quiet push: reminders on a board changed on another device.
    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        guard userInfo["type"] as? String == "reminders" else { completionHandler(.noData); return }
        Task {
            await BoardReminders.sync(mayAsk: false)
            completionHandler(.newData)
        }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // Simulator / no aps entitlement — push simply stays off.
    }
}
