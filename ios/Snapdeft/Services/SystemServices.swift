@preconcurrency import ActivityKit
@preconcurrency import AVFoundation
@preconcurrency import EventKit
@preconcurrency import LocalAuthentication
@preconcurrency import Photos
@preconcurrency import Speech
import SwiftUI
@preconcurrency import UserNotifications

// MARK: - Live Activities

/// Starts / updates / ends the recording and compression Live Activities (Dynamic Island).
final class LiveActivityManager {
    static let shared = LiveActivityManager()

    private var recording: Activity<RecordingActivityAttributes>?
    private var compression: Activity<CompressionActivityAttributes>?
    private var lastCompressionProgress: Double = -1

    private init() {}

    var isEnabled: Bool { ActivityAuthorizationInfo().areActivitiesEnabled }

    func startRecording(title: String, state: RecordingActivityAttributes.ContentState) {
        guard isEnabled else { return }
        endRecording()
        let attributes = RecordingActivityAttributes(title: title, accentHex: ThemeStore.shared.accentHex())
        recording = try? Activity.request(attributes: attributes, content: ActivityContent(state: state, staleDate: nil))
    }

    func updateRecording(_ state: RecordingActivityAttributes.ContentState) {
        guard let activity = recording else { return }
        Task { await activity.update(ActivityContent(state: state, staleDate: nil)) }
    }

    func endRecording() {
        guard let activity = recording else { return }
        recording = nil
        Task { await activity.end(nil, dismissalPolicy: .immediate) }
    }

    func startCompression(title: String, state: CompressionActivityAttributes.ContentState) {
        guard isEnabled else { return }
        if compression != nil {
            updateCompression(state, force: true)
            return
        }
        let attributes = CompressionActivityAttributes(title: title, accentHex: ThemeStore.shared.accentHex())
        compression = try? Activity.request(attributes: attributes, content: ActivityContent(state: state, staleDate: nil))
        lastCompressionProgress = state.progress
    }

    /// Throttled: only pushes when progress moved ≥ 3 % (ActivityKit has an update budget).
    func updateCompression(_ state: CompressionActivityAttributes.ContentState, force: Bool = false) {
        guard let activity = compression else { return }
        if !force, abs(state.progress - lastCompressionProgress) < 0.03 { return }
        lastCompressionProgress = state.progress
        Task { await activity.update(ActivityContent(state: state, staleDate: nil)) }
    }

    func endCompression(final state: CompressionActivityAttributes.ContentState?) {
        guard let activity = compression else { return }
        compression = nil
        lastCompressionProgress = -1
        let content = state.map { ActivityContent(state: $0, staleDate: nil) }
        Task { await activity.end(content, dismissalPolicy: .after(Date().addingTimeInterval(60))) }
    }

    /// Ends activities left over from a previous run.
    func cleanUpStale() {
        Task {
            for activity in Activity<RecordingActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            for activity in Activity<CompressionActivityAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
    }
}

// MARK: - App Lock

/// Face ID / Touch ID / passcode lock shown in its own window above everything (sheets too).
@Observable
final class AppLock {
    static let shared = AppLock()

    private(set) var isLocked: Bool
    private(set) var isAuthenticating = false
    @ObservationIgnored private var window: UIWindow?

    private init() {
        isLocked = AppPreferences.appLockEnabled
    }

    var biometryName: String {
        let context = LAContext()
        _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        switch context.biometryType {
        case .faceID: return "Face ID"
        case .touchID: return "Touch ID"
        case .opticID: return "Optic ID"
        default: return String(localized: "Passcode")
        }
    }

    func lockIfNeeded() {
        guard AppPreferences.appLockEnabled else { return }
        isLocked = true
        showWindow()
    }

    func showWindowIfLocked() {
        if isLocked { showWindow() }
    }

    func unlock() async {
        guard isLocked, !isAuthenticating else { return }
        if await authenticate(reason: String(localized: "Unlock Snapdeft")) {
            isLocked = false
            hideWindow()
        }
    }

    /// Asks for authentication before App Lock is turned on.
    func authenticate(reason: String) async -> Bool {
        isAuthenticating = true
        defer { isAuthenticating = false }
        let context = LAContext()
        var error: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
            // No passcode set — nothing to protect with; don't trap the user.
            return true
        }
        return (try? await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)) ?? false
    }

    private func showWindow() {
        guard window == nil,
              let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first else { return }
        let lockWindow = UIWindow(windowScene: scene)
        lockWindow.windowLevel = .alert + 1
        let root = AppLockScreen()
            .environment(ThemeStore.shared)
            .environment(self)
            .preferredColorScheme(ThemeStore.shared.appearance.colorScheme)
        lockWindow.rootViewController = UIHostingController(rootView: root)
        lockWindow.makeKeyAndVisible()
        window = lockWindow
    }

    private func hideWindow() {
        guard let lockWindow = window else { return }
        lockWindow.isHidden = true
        window = nil
        lockWindow.windowScene?.windows.first { $0 !== lockWindow }?.makeKey()
    }
}

// MARK: - Reminders

nonisolated enum RemindersService {
    nonisolated enum Failure: LocalizedError {
        case denied, noList
        var errorDescription: String? {
            switch self {
            case .denied: String(localized: "Snapdeft can't add to Reminders. Allow it in Settings › Snapdeft.")
            case .noList: String(localized: "No Reminders list is set up on this iPhone.")
            }
        }
    }

    /// Adds each task as a reminder in the default list. Returns how many were added.
    @concurrent
    static func add(_ tasks: [String]) async throws -> Int {
        let store = EKEventStore()
        guard try await store.requestFullAccessToReminders() else { throw Failure.denied }
        guard let calendar = store.defaultCalendarForNewReminders() else { throw Failure.noList }
        for task in tasks where !task.isEmpty {
            let reminder = EKReminder(eventStore: store)
            reminder.title = task
            reminder.calendar = calendar
            try store.save(reminder, commit: false)
        }
        try store.commit()
        return tasks.count
    }
}

// MARK: - Permissions (More › Permissions)

nonisolated enum PermissionKind: String, CaseIterable, Identifiable, Sendable {
    case camera, microphone, photos, notifications, speech

    var id: String { rawValue }

    var title: LocalizedStringResource {
        switch self {
        case .camera: "Camera"
        case .microphone: "Microphone"
        case .photos: "Photos"
        case .notifications: "Notifications"
        case .speech: "Speech recognition"
        }
    }

    var reason: LocalizedStringResource {
        switch self {
        case .camera: "Scan documents and QR codes. Images stay on your iPhone."
        case .microphone: "Record voice notes. Recordings stay on your iPhone."
        case .photos: "Pick photos to edit and save your results to Photos."
        case .notifications: "Tell you when a long task finishes, plus occasional news."
        case .speech: "Transcribe recordings on this iPhone, for free."
        }
    }

    var symbol: String {
        switch self {
        case .camera: "camera.fill"
        case .microphone: "mic.fill"
        case .photos: "photo.fill"
        case .notifications: "bell.badge.fill"
        case .speech: "text.bubble.fill"
        }
    }
}

nonisolated enum PermissionState: Sendable {
    case notAsked, allowed, limited, denied

    var title: LocalizedStringResource {
        switch self {
        case .notAsked: "Not asked yet"
        case .allowed: "Allowed"
        case .limited: "Limited"
        case .denied: "Off"
        }
    }
}

enum Permissions {
    static func state(of kind: PermissionKind) async -> PermissionState {
        switch kind {
        case .camera:
            return map(AVCaptureDevice.authorizationStatus(for: .video))
        case .microphone:
            switch AVAudioApplication.shared.recordPermission {
            case .granted: return .allowed
            case .denied: return .denied
            default: return .notAsked
            }
        case .photos:
            switch PHPhotoLibrary.authorizationStatus(for: .readWrite) {
            case .authorized: return .allowed
            case .limited: return .limited
            case .denied, .restricted: return .denied
            default:
                // Add-only access is separate; report it when that's all we have.
                return PHPhotoLibrary.authorizationStatus(for: .addOnly) == .authorized ? .limited : .notAsked
            }
        case .notifications:
            let settings = await UNUserNotificationCenter.current().notificationSettings()
            switch settings.authorizationStatus {
            case .authorized, .ephemeral: return .allowed
            case .provisional: return .limited
            case .denied: return .denied
            default: return .notAsked
            }
        case .speech:
            switch SFSpeechRecognizer.authorizationStatus() {
            case .authorized: return .allowed
            case .denied, .restricted: return .denied
            default: return .notAsked
            }
        }
    }

    private static func map(_ status: AVAuthorizationStatus) -> PermissionState {
        switch status {
        case .authorized: .allowed
        case .denied, .restricted: .denied
        default: .notAsked
        }
    }

    /// Camera access, asked just before a scanner opens.
    static func requestCamera() async -> Bool {
        await AVCaptureDevice.requestAccess(for: .video)
    }

    static func requestMicrophone() async -> Bool {
        await AVAudioApplication.requestRecordPermission()
    }

    static func requestSpeech() async -> Bool {
        await SpeechAuthorization.request()
    }

    static func openSettings() {
        if let url = URL(string: UIApplication.openSettingsURLString) {
            UIApplication.shared.open(url)
        }
    }
}

/// `SFSpeechRecognizer.requestAuthorization` calls back on a background queue, so bridge it from a
/// nonisolated context.
nonisolated enum SpeechAuthorization {
    @concurrent
    static func request() async -> Bool {
        await withCheckedContinuation { (continuation: CheckedContinuation<Bool, Never>) in
            SFSpeechRecognizer.requestAuthorization { status in
                continuation.resume(returning: status == .authorized)
            }
        }
    }
}
