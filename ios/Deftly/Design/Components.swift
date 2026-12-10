import SwiftUI

// MARK: - Buttons

/// Primary CTA: signature gradient slowly panning, text in white / near-black (WCAG rule).
struct PrimaryGradientButtonStyle: ButtonStyle {
    var fullWidth: Bool = true

    func makeBody(configuration: Configuration) -> some View {
        PrimaryGradientButton(configuration: configuration, fullWidth: fullWidth)
    }

    private struct PrimaryGradientButton: View {
        let configuration: ButtonStyleConfiguration
        let fullWidth: Bool
        @Environment(ThemeStore.self) private var theme
        @Environment(\.isEnabled) private var isEnabled

        var body: some View {
            configuration.label
                .font(.headline)
                .foregroundStyle(theme.onAccentColor)
                .padding(.horizontal, 22)
                .padding(.vertical, 15)
                .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: 44)
                .background {
                    PanningGradient(accent: theme.accentColor)
                        .clipShape(Capsule())
                }
                .tintedShadow(theme.accentColor, opacity: 0.28, radius: 14, y: 6)
                .opacity(isEnabled ? 1 : 0.45)
                .scaleEffect(configuration.isPressed ? 0.97 : 1)
                .animation(.bouncy(duration: 0.25), value: configuration.isPressed)
                .contentShape(Capsule())
        }
    }
}

/// Secondary: solid surface capsule with an accent label.
struct SecondaryButtonStyle: ButtonStyle {
    var fullWidth: Bool = true

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline)
            .foregroundStyle(.tint)
            .padding(.horizontal, 20)
            .padding(.vertical, 14)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: 44)
            .background(Palette.surface2, in: Capsule())
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.bouncy(duration: 0.25), value: configuration.isPressed)
            .contentShape(Capsule())
    }
}

extension ButtonStyle where Self == PrimaryGradientButtonStyle {
    static var deftlyPrimary: PrimaryGradientButtonStyle { PrimaryGradientButtonStyle() }
    static var deftlyPrimaryCompact: PrimaryGradientButtonStyle { PrimaryGradientButtonStyle(fullWidth: false) }
}

extension ButtonStyle where Self == SecondaryButtonStyle {
    static var deftlySecondary: SecondaryButtonStyle { SecondaryButtonStyle() }
    static var deftlySecondaryCompact: SecondaryButtonStyle { SecondaryButtonStyle(fullWidth: false) }
}

// MARK: - Surfaces

/// Solid content card (glass is for floating chrome only).
struct Card<Content: View>: View {
    var padding: CGFloat = 16
    @ViewBuilder var content: Content
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        content
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Radius.card, style: .continuous).stroke(Palette.line, lineWidth: 0.5))
            .tintedShadow(theme.accentColor, opacity: 0.08, radius: 14, y: 4)
    }
}

struct SectionHeader: View {
    var title: LocalizedStringKey
    var trailing: LocalizedStringKey? = nil
    var action: (() -> Void)? = nil

    var body: some View {
        HStack {
            Text(title).font(.title3.weight(.bold)).foregroundStyle(Palette.ink)
            Spacer()
            if let trailing, let action {
                Button(trailing, action: action).font(.subheadline.weight(.semibold))
            }
        }
        .accessibilityAddTraits(.isHeader)
    }
}

// MARK: - Tool tiles

/// Rounded tile filled with the signature gradient and the tool's SF Symbol.
struct ToolIconTile: View {
    var symbol: String
    var size: CGFloat = 48
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.3, style: .continuous)
            .fill(theme.gradient)
            .frame(width: size, height: size)
            .overlay {
                Image(systemName: symbol)
                    .font(.system(size: size * 0.44, weight: .semibold))
                    .foregroundStyle(theme.onAccentColor)
            }
            .tintedShadow(theme.accentColor, opacity: 0.22, radius: 8, y: 3)
            .accessibilityHidden(true)
    }
}

/// A bundled Fluent Emoji 3D image, falling back to the system emoji glyph when the asset
/// isn't in the bundle (run scripts/fetch-emoji.sh to bundle them).
struct FluentEmoji: View {
    var asset: String
    var fallback: String
    var size: CGFloat = 48

    init(asset: String, fallback: String, size: CGFloat = 48) {
        self.asset = asset
        self.fallback = fallback
        self.size = size
    }

    init(key: FluentEmojiKey, size: CGFloat = 48) {
        self.init(asset: key.assetName, fallback: key.glyph, size: size)
    }

    var body: some View {
        if let image = UIImage(named: asset) {
            Image(uiImage: image)
                .resizable()
                .interpolation(.high)
                .scaledToFit()
                .frame(width: size, height: size)
                .accessibilityHidden(true)
        } else {
            Text(fallback)
                .font(.system(size: size * 0.82))
                .frame(width: size, height: size)
                .accessibilityHidden(true)
        }
    }
}

nonisolated enum Emoji {
    static let sparkles = ("Emoji/sparkles", "✨")
    static let wave = ("Emoji/wave", "👋")
    static let party = ("Emoji/party", "🎉")
    static let locked = ("Emoji/lock", "🔒")
}

/// Pastel tool card (DESIGN.md v2): 28 pt corners, pastel fill, a chunky 3D emoji overflowing the
/// top-right corner with a gentle float, bold title bottom-left.
struct ToolCard: View {
    var tool: DeftlyTool
    var badge: String?
    var showsSubtitle = false
    var disabled = false
    var hasAI = false

    var body: some View {
        let pastel = Color.dynamic(light: tool.pastelHex.light, dark: tool.pastelHex.dark)
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                if let badge { BadgeLabel(badge: badge) }
                if hasAI { AIBadge(compact: true) }
            }
            Spacer(minLength: 46)
            Text(tool.title)
                .font(.headline.weight(.bold))
                .foregroundStyle(Palette.ink)
                .lineLimit(2)
                .minimumScaleFactor(0.85)
                .fixedSize(horizontal: false, vertical: true)
            if showsSubtitle {
                Text(tool.subtitle)
                    .font(.caption)
                    .foregroundStyle(Palette.ink2)
                    .lineLimit(2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, minHeight: showsSubtitle ? 168 : 142, alignment: .topLeading)
        .background(pastel, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        .overlay(alignment: .topTrailing) {
            FluentEmoji(asset: tool.emojiAsset, fallback: tool.emoji, size: 74)
                .floating(amplitude: 3, period: 4, phase: Double(DeftlyTool.allCases.firstIndex(of: tool) ?? 0))
                .offset(x: 8, y: -16)
        }
        .opacity(disabled ? 0.5 : 1)
        .contentShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// AI marker (DESIGN.md v2): a 4-point sparkle + "AI" in the red gradient. Shown next to every
/// AI feature so people can tell at a glance what uses AI credits.
struct AIBadge: View {
    var compact = false
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        HStack(spacing: 3) {
            Image(systemName: "sparkle")
                .font(compact ? .caption2.weight(.bold) : .caption.weight(.bold))
            Text("AI")
                .font(compact ? .caption2.weight(.heavy) : .caption.weight(.heavy))
        }
        .foregroundStyle(theme.gradient)
        .padding(.horizontal, compact ? 6 : 8)
        .padding(.vertical, compact ? 3 : 4)
        .background(theme.accentColor.opacity(0.12), in: Capsule())
        .accessibilityElement()
        .accessibilityLabel(Text("Uses AI"))
    }
}

/// "✨ AI · uses 1 AI credit" label for AI buttons.
struct AILabel: View {
    var title: LocalizedStringKey
    var symbol: String = "sparkle"

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: symbol)
            Text(title)
            AIBadge(compact: true)
        }
    }
}

/// Small caption under AI actions.
struct AICreditNote: View {
    var credits: Int = 1
    var body: some View {
        Group {
            if credits == 1 {
                Text("✨ Uses 1 AI credit. On-device tools are always free.")
            } else {
                Text("✨ Uses \(credits) AI credits. On-device tools are always free.")
            }
        }
        .font(.caption)
            .foregroundStyle(Palette.ink2)
    }
}

struct BadgeLabel: View {
    var badge: String
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        Text(label)
            .font(.caption2.weight(.bold))
            .textCase(.uppercase)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .foregroundStyle(theme.accentColor)
            .background(theme.accentColor.opacity(0.14), in: Capsule())
    }

    private var label: LocalizedStringKey {
        switch badge {
        case "new": "New"
        case "beta": "Beta"
        case "soon": "Soon"
        default: LocalizedStringKey(badge)
        }
    }
}

// MARK: - Progress

/// Ring painted with the signature gradient.
struct ProgressRing: View {
    var progress: Double
    var lineWidth: CGFloat = 6
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        ZStack {
            Circle().stroke(Palette.line, lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: min(max(progress, 0), 1))
                .stroke(SignatureGradient.angular(theme.accentColor), style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(.smooth, value: progress)
        }
        .accessibilityElement()
        .accessibilityLabel(Text("Progress"))
        .accessibilityValue(Text("\(Int((progress * 100).rounded())) percent"))
    }
}

// MARK: - Misc

struct EmptyStateView: View {
    var symbol: String
    var title: LocalizedStringKey
    var message: LocalizedStringKey

    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: symbol)
                .font(.system(size: 40, weight: .semibold))
                .foregroundStyle(.tint)
                .symbolEffect(.pulse)
            Text(title).font(.headline).foregroundStyle(Palette.ink)
            Text(message).font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
        }
        .padding(32)
        .frame(maxWidth: .infinity)
    }
}

/// Filter chip (radius 10).
struct ChipButton: View {
    var title: LocalizedStringKey
    var symbol: String?
    var selected: Bool
    var action: () -> Void
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let symbol { Image(systemName: symbol) }
                Text(title)
            }
            .font(.subheadline.weight(.semibold))
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .foregroundStyle(selected ? theme.onAccentColor : Palette.ink)
            .background {
                if selected {
                    RoundedRectangle(cornerRadius: Radius.chip, style: .continuous).fill(theme.gradient)
                } else {
                    RoundedRectangle(cornerRadius: Radius.chip, style: .continuous).fill(Palette.surface2)
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Checkerboard to show transparency behind cut-outs.
struct CheckerboardBackground: View {
    var squareSize: CGFloat = 10

    var body: some View {
        Canvas { context, size in
            let light = Color(white: 0.94), dark = Color(white: 0.82)
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(light))
            let cols = Int(ceil(size.width / squareSize)), rows = Int(ceil(size.height / squareSize))
            for row in 0..<rows {
                for col in 0..<cols where (row + col) % 2 == 1 {
                    let rect = CGRect(x: CGFloat(col) * squareSize, y: CGFloat(row) * squareSize, width: squareSize, height: squareSize)
                    context.fill(Path(rect), with: .color(dark))
                }
            }
        }
        .accessibilityHidden(true)
    }
}

/// "Saved to iCloud Drive › Deftly › Scans" line with an icon.
struct SavedLocationLabel: View {
    var text: String

    var body: some View {
        Label {
            Text(text).font(.footnote.weight(.medium))
        } icon: {
            Image(systemName: "checkmark.circle.fill").foregroundStyle(Palette.success)
        }
        .foregroundStyle(Palette.ink2)
    }
}

/// Small info / warning callout.
struct Callout: View {
    var symbol: String = "info.circle.fill"
    var text: LocalizedStringKey
    var tint: Color = Palette.ink2

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: symbol).foregroundStyle(tint)
            Text(text).font(.footnote).foregroundStyle(Palette.ink2).fixedSize(horizontal: false, vertical: true)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface2, in: RoundedRectangle(cornerRadius: Radius.control, style: .continuous))
    }
}

/// Page background used by most screens.
struct ScreenBackground: View {
    var body: some View {
        Palette.paper.ignoresSafeArea()
    }
}
