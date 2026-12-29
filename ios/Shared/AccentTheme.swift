import SwiftUI
import UIKit

/// User-selectable colour themes from BRAND.md — same order and ids on every platform.
/// `custom` ("Your colour") uses the hex stored separately under `accentCustom`.
nonisolated enum AccentPreset: String, CaseIterable, Identifiable, Codable, Sendable {
    case crimson, ruby, coral, sunset, amber, mint, ocean, iris, graphite, custom

    static let `default`: AccentPreset = .crimson

    var id: String { rawValue }

    /// The nine fixed presets (everything except `custom`), in brand order.
    static var presets: [AccentPreset] { allCases.filter { $0 != .custom } }

    /// Unknown or missing ids fall back to Crimson.
    static func from(id: String?) -> AccentPreset {
        guard let id, let preset = AccentPreset(rawValue: id.lowercased()) else { return .default }
        return preset
    }

    /// Light-appearance hex. `nil` for `custom`.
    var hex: UInt32? {
        switch self {
        case .crimson: 0xC8283A
        case .ruby: 0x9E1830
        case .coral: 0xC43C3C
        case .sunset: 0xB9480F
        case .amber: 0x8F5D00
        case .mint: 0x0B7A5A
        case .ocean: 0x0B62C4
        case .iris: 0x4C3FD6
        case .graphite: 0x3F444C
        case .custom: nil
        }
    }

    var name: LocalizedStringResource {
        switch self {
        case .crimson: "Crimson"
        case .ruby: "Ruby"
        case .coral: "Coral"
        case .sunset: "Sunset"
        case .amber: "Amber"
        case .mint: "Mint"
        case .ocean: "Ocean"
        case .iris: "Iris"
        case .graphite: "Graphite"
        case .custom: "Your colour"
        }
    }
}

/// Appearance preference: System (default) · Light · Dark.
nonisolated enum AppearanceMode: String, CaseIterable, Identifiable, Codable, Sendable {
    case system, light, dark

    var id: String { rawValue }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }

    var title: LocalizedStringResource {
        switch self {
        case .system: "System"
        case .light: "Light"
        case .dark: "Dark"
        }
    }
}

/// Pure colour maths (hex parsing/formatting, WCAG luminance, mixing). Unit-tested.
nonisolated enum ColorMath {
    static let brandRed: UInt32 = 0xC8283A
    static let brandRedDark: UInt32 = 0xD63A4B
    static let nearBlack: UInt32 = 0x0B0B0C

    /// Parses `#RRGGBB`, `RRGGBB`, `#RGB` (case-insensitive). Returns nil for anything else.
    static func parseHex(_ string: String) -> UInt32? {
        var s = string.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 {
            s = s.map { "\($0)\($0)" }.joined()
        }
        guard s.count == 6, s.allSatisfy({ $0.isHexDigit }) else { return nil }
        return UInt32(s, radix: 16)
    }

    /// `#RRGGBB` (upper-case).
    static func hexString(_ hex: UInt32) -> String {
        String(format: "#%06X", hex & 0xFFFFFF)
    }

    static func components(_ hex: UInt32) -> (r: Double, g: Double, b: Double) {
        (Double((hex >> 16) & 0xFF) / 255, Double((hex >> 8) & 0xFF) / 255, Double(hex & 0xFF) / 255)
    }

    /// Builds a hex from 0…1 components (values are clamped — wide-gamut pickers can exceed 0…1).
    static func hex(r: Double, g: Double, b: Double) -> UInt32 {
        func byte(_ v: Double) -> UInt32 { UInt32((min(max(v, 0), 1) * 255).rounded()) }
        return (byte(r) << 16) | (byte(g) << 8) | byte(b)
    }

    /// WCAG 2.x relative luminance (0 = black, 1 = white).
    static func relativeLuminance(_ hex: UInt32) -> Double {
        func linear(_ c: Double) -> Double {
            c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        let (r, g, b) = components(hex)
        return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
    }

    /// BRAND.md: text on an accent is near-black when the accent's luminance is above 0.42.
    static func prefersDarkText(on hex: UInt32) -> Bool {
        relativeLuminance(hex) > 0.42
    }

    static func onAccentHex(_ hex: UInt32) -> UInt32 {
        prefersDarkText(on: hex) ? nearBlack : 0xFFFFFF
    }

    /// Simple sRGB mix (`t` = 0 → a, 1 → b). Used where `Color.mix` isn't convenient.
    static func mix(_ a: UInt32, _ b: UInt32, _ t: Double) -> UInt32 {
        let ca = components(a), cb = components(b)
        let k = min(max(t, 0), 1)
        return hex(r: ca.r + (cb.r - ca.r) * k, g: ca.g + (cb.g - ca.g) * k, b: ca.b + (cb.b - ca.b) * k)
    }
}

/// The persisted theme (App Group defaults, so widgets and Live Activities match the app).
nonisolated struct ThemeSnapshot: Equatable, Sendable {
    var accent: AccentPreset
    var customHex: UInt32
    var appearance: AppearanceMode

    static let standard = ThemeSnapshot(accent: .crimson, customHex: ColorMath.brandRed, appearance: .system)

    /// Resolved accent hex. Crimson brightens to #D63A4B in dark mode (DESIGN-v3).
    func accentHex(dark: Bool) -> UInt32 {
        switch accent {
        case .crimson: return dark ? ColorMath.brandRedDark : ColorMath.brandRed
        case .custom: return customHex
        default: return accent.hex ?? ColorMath.brandRed
        }
    }

    /// Dynamic SwiftUI colour that follows light/dark.
    var accentColor: Color {
        Color.dynamic(light: accentHex(dark: false), dark: accentHex(dark: true))
    }

    /// White or near-black, whichever reads on the accent.
    var onAccentColor: Color {
        Color.dynamic(light: ColorMath.onAccentHex(accentHex(dark: false)),
                      dark: ColorMath.onAccentHex(accentHex(dark: true)))
    }

    /// `prefix` separates the user's chosen theme ("chosen.") from the effective one (App Group).
    static func load(from defaults: UserDefaults = SnapdeftShared.defaults, prefix: String = "") -> ThemeSnapshot {
        let accent = AccentPreset.from(id: defaults.string(forKey: prefix + SnapdeftShared.Keys.accent))
        let custom = defaults.string(forKey: prefix + SnapdeftShared.Keys.accentCustom).flatMap(ColorMath.parseHex) ?? ColorMath.brandRed
        let appearance = AppearanceMode(rawValue: defaults.string(forKey: prefix + SnapdeftShared.Keys.appearance) ?? "") ?? .system
        return ThemeSnapshot(accent: accent, customHex: custom, appearance: appearance)
    }

    func save(to defaults: UserDefaults = SnapdeftShared.defaults, prefix: String = "") {
        defaults.set(accent.rawValue, forKey: prefix + SnapdeftShared.Keys.accent)
        defaults.set(ColorMath.hexString(customHex), forKey: prefix + SnapdeftShared.Keys.accentCustom)
        defaults.set(appearance.rawValue, forKey: prefix + SnapdeftShared.Keys.appearance)
    }
}

extension Color {
    /// `Color(hex: 0xE5243B)`
    nonisolated init(hex: UInt32, opacity: Double = 1) {
        let c = ColorMath.components(hex)
        self.init(.sRGB, red: c.r, green: c.g, blue: c.b, opacity: opacity)
    }

    /// A colour that resolves differently in light and dark appearances.
    nonisolated static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            let c = ColorMath.components(hex)
            return UIColor(red: CGFloat(c.r), green: CGFloat(c.g), blue: CGFloat(c.b), alpha: 1)
        })
    }
}

/// The signature gradient (DESIGN.md v2): red → dark red only, 135°. The dark stop is derived
/// from the current accent (accent mixed 50 % with black), except Crimson which uses the exact
/// brand stops (#E5243B → #7A0A16 light, #FF3B52 → #8E0E1C dark).
nonisolated enum SignatureGradient {
    static func deep(_ accent: Color) -> Color { accent.mix(with: .black, by: 0.5) }

    static let brandDeep = Color.dynamic(light: 0x7A0A16, dark: 0x8E0E1C)

    /// Design v3 is flat: both stops are the accent (API kept so call sites stay simple).
    static func colors(_ accent: Color, deep: Color? = nil) -> [Color] {
        [accent, accent]
    }

    static func linear(_ accent: Color,
                       deep: Color? = nil,
                       startPoint: UnitPoint = .topLeading,
                       endPoint: UnitPoint = .bottomTrailing) -> LinearGradient {
        LinearGradient(colors: colors(accent, deep: deep), startPoint: startPoint, endPoint: endPoint)
    }

    /// Loops back to the start colour so a rotating ring has no seam.
    static func angular(_ accent: Color, deep: Color? = nil, angle: Angle = .zero) -> AngularGradient {
        let d = deep ?? Self.deep(accent)
        _ = d
        return AngularGradient(gradient: Gradient(colors: [accent, accent]), center: .center, angle: angle)
    }
}

extension ThemeSnapshot {
    /// Dark gradient stop for this theme.
    /// Design v3: no second stop — the "deep" colour is the accent itself.
    var deepColor: Color { accentColor }

    var gradient: LinearGradient { SignatureGradient.linear(accentColor, deep: deepColor) }
}
