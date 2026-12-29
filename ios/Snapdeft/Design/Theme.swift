import SwiftUI
import WidgetKit

/// Brand palette (BRAND.md) as dynamic light/dark colours.
nonisolated enum Palette {
    // Design v3 tokens: warm paper neutrals.
    static let paper = Color.dynamic(light: 0xF7F5F1, dark: 0x141312)
    static let surface = Color.dynamic(light: 0xFFFFFF, dark: 0x1B1A18)
    static let surface2 = Color.dynamic(light: 0xF0EDE8, dark: 0x252321)
    static let ink = Color.dynamic(light: 0x1C1A17, dark: 0xEEEAE4)
    static let ink2 = Color.dynamic(light: 0x57524B, dark: 0xA9A39A)
    static let muted = Color.dynamic(light: 0x78726A, dark: 0x8A847B)
    /// Hairline: ink at 9 % (light) / 8 % (dark), pre-mixed on the page colour.
    static let line = Color.dynamic(light: 0xE3E0DB, dark: 0x2C2A28)
    static let success = Color.dynamic(light: 0x0B7A5A, dark: 0x3CC69A)
    static let warning = Color.dynamic(light: 0x8F5D00, dark: 0xE0A93A)
    static let danger = Color.dynamic(light: 0xB42318, dark: 0xF2675B)
    static let spark = Color.dynamic(light: 0xFFFFFF, dark: 0xFFFFFF)
    static let black = Color(hex: 0x1C1A17)
}

/// Corner radii (BRAND.md): chips 10 · controls 14 · cards 24 · sheets 28.
nonisolated enum Radius {
    static let tag: CGFloat = 6
    static let chip: CGFloat = 10
    static let control: CGFloat = 14
    static let card: CGFloat = 24
    static let banner: CGFloat = 28
    static let sheet: CGFloat = 28
}

/// Live theme (accent preset / custom colour / appearance), persisted in the App Group so
/// widgets and Live Activities use the same colours.
/// DESIGN.md v2: colour themes are a signed-in perk — signed-out people always see Crimson and can
/// only change Light / Dark / System. Their stored choice is kept and comes back after sign-in.
@Observable
final class ThemeStore {
    static let shared = ThemeStore()

    /// What the user picked (persisted under its own keys in the standard defaults).
    private(set) var chosen: ThemeSnapshot
    private(set) var colorThemesUnlocked = false

    private init() {
        chosen = ThemeSnapshot.load(from: .standard, prefix: "chosen.")
    }

    /// The theme in effect.
    var snapshot: ThemeSnapshot {
        colorThemesUnlocked ? chosen : ThemeSnapshot(accent: .crimson, customHex: chosen.customHex, appearance: chosen.appearance)
    }

    var accent: AccentPreset {
        get { snapshot.accent }
        set { chosen.accent = newValue; persist() }
    }

    var customHex: UInt32 {
        get { chosen.customHex }
        set { chosen.customHex = newValue; persist() }
    }

    var appearance: AppearanceMode {
        get { chosen.appearance }
        set { chosen.appearance = newValue; persist() }
    }

    var accentColor: Color { snapshot.accentColor }
    var deepColor: Color { snapshot.deepColor }
    var onAccentColor: Color { snapshot.onAccentColor }
    var gradient: LinearGradient { snapshot.gradient }

    /// Hex of the current accent for the given appearance (used by Live Activities).
    func accentHex(dark: Bool = false) -> UInt32 { snapshot.accentHex(dark: dark) }

    /// Called by AuthService whenever the signed-in state changes.
    func setColorThemesUnlocked(_ unlocked: Bool) {
        guard unlocked != colorThemesUnlocked else { return }
        colorThemesUnlocked = unlocked
        publish()
    }

    /// Sets "Your colour" from a ColorPicker colour and selects it.
    func setCustomColor(_ color: Color) {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        UIColor(color).getRed(&r, green: &g, blue: &b, alpha: &a)
        chosen.customHex = ColorMath.hex(r: Double(r), g: Double(g), b: Double(b))
        chosen.accent = .custom
        persist()
    }

    func resetToDefault() {
        chosen = .standard
        persist()
    }

    private func persist() {
        chosen.save(to: .standard, prefix: "chosen.")
        publish()
    }

    /// Writes the *effective* theme to the App Group for widgets / Live Activities.
    private func publish() {
        snapshot.save()
        WidgetCenter.shared.reloadAllTimelines()
    }
}

/// UserDefaults-backed preferences (read with @AppStorage in views, statically in services).
nonisolated enum PrefKey {
    static let haptics = "haptics"
    static let storageLocation = "storageLocation"
    static let appLock = "appLock"
    static let taskNotifications = "taskNotifications"
    static let onboarded = "onboarded"
    static let historySync = "historySync"
    static let recentTool = "recentTool"
}

nonisolated enum AppPreferences {
    static var hapticsEnabled: Bool {
        UserDefaults.standard.object(forKey: PrefKey.haptics) as? Bool ?? true
    }

    static var appLockEnabled: Bool {
        UserDefaults.standard.bool(forKey: PrefKey.appLock)
    }

    static var taskNotificationsEnabled: Bool {
        UserDefaults.standard.object(forKey: PrefKey.taskNotifications) as? Bool ?? true
    }

    static var historySyncEnabled: Bool {
        UserDefaults.standard.bool(forKey: PrefKey.historySync)
    }
}

/// Haptics routed through `.sensoryFeedback` at the root (BRAND.md table). Call from anywhere
/// on the main actor; respects the Haptics toggle.
@Observable
final class HapticBus {
    static let shared = HapticBus()

    private(set) var selection = 0
    private(set) var capture = 0
    private(set) var success = 0
    private(set) var failure = 0
    private(set) var record = 0

    func selectionChanged() { selection &+= 1 }
    /// Code detected / capture.
    func captured() { capture &+= 1 }
    /// Task finished / saved.
    func succeeded() { success &+= 1 }
    /// Error / limit reached.
    func failed() { failure &+= 1 }
    /// Record start / stop.
    func recordToggled() { record &+= 1 }
}

extension View {
    /// Attach once, at the root.
    func snapdeftHaptics(_ bus: HapticBus) -> some View {
        self
            .sensoryFeedback(.selection, trigger: bus.selection) { _, _ in AppPreferences.hapticsEnabled }
            .sensoryFeedback(.impact(flexibility: .rigid), trigger: bus.capture) { _, _ in AppPreferences.hapticsEnabled }
            .sensoryFeedback(.success, trigger: bus.success) { _, _ in AppPreferences.hapticsEnabled }
            .sensoryFeedback(.error, trigger: bus.failure) { _, _ in AppPreferences.hapticsEnabled }
            .sensoryFeedback(.impact(weight: .semibold), trigger: bus.record) { _, _ in AppPreferences.hapticsEnabled }
    }

    /// Local selection haptic for pickers/toggles.
    func selectionHaptic<T: Equatable>(trigger: T) -> some View {
        sensoryFeedback(.selection, trigger: trigger) { _, _ in AppPreferences.hapticsEnabled }
    }
}
