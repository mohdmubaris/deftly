import SwiftData
import SwiftUI

/// Home is driven by the dashboard (`/config`): greeting (`content.appGreeting`), promo carousel
/// (`promos`), then the tool cards (2 per row). The last config is cached, so this renders offline.
struct HomeView: View {
    @Environment(ThemeStore.self) private var theme
    @Environment(AuthService.self) private var auth
    @Environment(RemoteConfigService.self) private var remote
    @Environment(AppState.self) private var appState
    @Query(sort: \LibraryItem.createdAt, order: .reverse) private var items: [LibraryItem]

    private let columns = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                header
                if !remote.config.promos.isEmpty {
                    PromoCarousel(promos: remote.config.promos)
                        .padding(.horizontal, -20)
                        .appearRise()
                } else if !remote.hasLoaded {
                    RoundedRectangle(cornerRadius: Radius.banner, style: .continuous)
                        .fill(Palette.surface2)
                        .frame(height: 156)
                        .shimmer()
                }
                if remote.config.maintenance {
                    Callout(symbol: "wrench.and.screwdriver.fill",
                            text: "Snapdeft's online features are under maintenance. On-device tools work as usual.",
                            tint: Palette.warning)
                }
                if remote.config.banner.enabled, !remote.config.banner.text.isEmpty {
                    Button {
                        if let link = remote.config.banner.url { appState.open(href: link) }
                    } label: {
                        Callout(symbol: "megaphone.fill", text: LocalizedStringKey(remote.config.banner.text), tint: theme.accentColor)
                    }
                    .buttonStyle(.plain)
                }
                HStack(spacing: 6) {
                    Text("Most tools are free")
                    Text("·")
                    Image(systemName: "sparkle").foregroundStyle(theme.accentColor)
                    Text("AI when you want it")
                }
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Palette.ink2)
                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(SnapdeftTool.allCases) { tool in
                        NavigationLink(value: Route.tool(tool)) {
                            ToolCard(tool: tool, badge: remote.config.badge(for: tool),
                                     disabled: !remote.config.isEnabled(tool), hasAI: tool.hasAIFeatures)
                        }
                        .buttonStyle(.plain)
                        .scrollReveal()
                    }
                }
                Button {
                    appState.open(href: "/boards")
                } label: {
                    HStack(spacing: 14) {
                        Image(systemName: "square.on.square.dashed")
                            .font(.title3)
                            .foregroundStyle(theme.accentColor)
                            .frame(width: 44, height: 44)
                            .background(Palette.surface2, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Boards").font(.headline).foregroundStyle(Palette.ink)
                            Text("Notes, photos, files and links for each client on one board. Opens in your browser.")
                                .font(.footnote)
                                .foregroundStyle(Palette.ink2)
                                .multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(16)
                    .background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
                }
                .buttonStyle(.plain)
                recents
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 32)
        }
        .background {
            Palette.paper.ignoresSafeArea()
        }
        .navigationTitle("Snapdeft")
        .toolbarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    if auth.isSignedIn { appState.selectedTab = .more } else { appState.showSignIn = true }
                } label: {
                    Image(systemName: auth.isSignedIn ? "person.crop.circle.fill" : "person.crop.circle")
                }
                .accessibilityLabel(auth.isSignedIn ? Text("Account") : Text("Sign in"))
            }
        }
        .task { Analytics.shared.track(.pageview, path: "/home") }
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(RemoteConfig.Content.greeting(remote.config.content.appGreeting, name: auth.account?.firstName))
                    .font(.title2.weight(.semibold))
                    .foregroundStyle(Palette.ink)
                if !remote.config.content.heroTitle.isEmpty {
                    Text(remote.config.content.heroTitle)
                        .font(.subheadline)
                        .foregroundStyle(Palette.ink2)
                }
            }
            Spacer()
            SnapdeftLogoTile(accent: theme.accentColor, deep: theme.deepColor, size: 44)
        }
        .padding(.top, 8)
    }

    @ViewBuilder
    private var recents: some View {
        if !items.isEmpty {
            SectionHeader(title: "Recents", trailing: "See all") { appState.selectedTab = .library }
            VStack(spacing: 0) {
                ForEach(items.prefix(5)) { item in
                    LibraryRow(item: item).padding(.vertical, 8)
                    if item.id != items.prefix(5).last?.id { Divider() }
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 6)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
        }
    }
}

extension SnapdeftTool {
    /// Tools that offer at least one AI feature.
    var hasAIFeatures: Bool {
        switch self {
        case .scanner, .qr, .background, .recorder, .notes: true
        case .compressor, .converter, .pdfEditor: false
        }
    }
}

/// Promo banner tones (design v3): "red" = accent fill, "dark" = ink fill, pastel tones = a plain
/// card with a hairline.
enum PromoTone {
    static func isFilled(_ tone: String) -> Bool { tone == "red" || tone == "dark" }
}

/// Dashboard-driven banner carousel (design v3): radius-20 cards, swipeable, auto-advances every
/// 6 s (pauses while touched and under Reduce Motion), with small code-drawn art per banner.
struct PromoCarousel: View {
    var promos: [RemoteConfig.Promo]
    @Environment(ThemeStore.self) private var theme
    @Environment(AppState.self) private var appState
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var current: String?
    @State private var paused = false

    var body: some View {
        VStack(spacing: 10) {
            ScrollView(.horizontal) {
                LazyHStack(spacing: 12) {
                    ForEach(promos) { promo in
                        card(promo)
                            .containerRelativeFrame(.horizontal) { width, _ in width * 0.88 }
                            .id(promo.id)
                    }
                }
                .scrollTargetLayout()
            }
            .contentMargins(.horizontal, 20, for: .scrollContent)
            .scrollTargetBehavior(.viewAligned)
            .scrollPosition(id: $current)
            .scrollIndicators(.hidden)
            .simultaneousGesture(DragGesture(minimumDistance: 4)
                .onChanged { _ in paused = true }
                .onEnded { _ in paused = false })
            if promos.count > 1 {
                HStack(spacing: 6) {
                    ForEach(promos) { promo in
                        let active = promo.id == (current ?? promos.first?.id)
                        Capsule()
                            .fill(active ? theme.accentColor : Palette.line)
                            .frame(width: active ? 16 : 6, height: 6)
                    }
                }
                .animation(Motion.feedback, value: current)
                .accessibilityHidden(true)
            }
        }
        .task(id: promos.map(\.id)) {
            guard promos.count > 1 else { return }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(6))
                if paused || reduceMotion { continue }
                let index = promos.firstIndex { $0.id == current } ?? 0
                withAnimation(Motion.entrance) { current = promos[(index + 1) % promos.count].id }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text("Highlights"))
    }

    private func card(_ promo: RemoteConfig.Promo) -> some View {
        let filled = PromoTone.isFilled(promo.tone)
        let fill: Color = promo.tone == "red" ? theme.accentColor : promo.tone == "dark" ? Palette.ink : Palette.surface
        let text: Color = promo.tone == "red" ? theme.onAccentColor : promo.tone == "dark" ? Palette.paper : Palette.ink
        return Button {
            Analytics.shared.track(.pageview, path: "/promo/\(promo.id)")
            appState.open(href: promo.href)
        } label: {
            HStack(alignment: .center, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(promo.title).font(.headline.weight(.semibold)).lineLimit(2)
                    if !promo.subtitle.isEmpty {
                        Text(promo.subtitle).font(.subheadline).opacity(0.8).lineLimit(3)
                    }
                    Spacer(minLength: 8)
                    if !promo.cta.isEmpty {
                        HStack(spacing: 4) {
                            Text(promo.cta)
                            Image(systemName: "arrow.right").font(.caption.weight(.semibold))
                        }
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 12).padding(.vertical, 7)
                        .background(filled ? AnyShapeStyle(Color.white.opacity(0.94)) : AnyShapeStyle(theme.accentColor),
                                    in: RoundedRectangle(cornerRadius: Radius.control, style: .continuous))
                        .foregroundStyle(filled ? Palette.black : theme.onAccentColor)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                BannerArt(kind: BannerArt.kind(for: promo.emoji), inverted: filled)
                    .frame(width: 118)
            }
            .foregroundStyle(text)
            .padding(16)
            .frame(maxWidth: .infinity, minHeight: 156, alignment: .topLeading)
            .background(fill, in: RoundedRectangle(cornerRadius: Radius.banner, style: .continuous))
            .overlay {
                if !filled {
                    RoundedRectangle(cornerRadius: Radius.banner, style: .continuous).stroke(Palette.line, lineWidth: 1)
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }
}

/// Small product moments drawn in SwiftUI for promo banners (mirrors web `banner-art.tsx`):
/// a document with an answer bubble, a QR code, an AI credit meter, compress bars, a cut-out on
/// a checkerboard, a to-do list. Flat, neutral, one accent.
struct BannerArt: View {
    enum Kind { case doc, plan, compress, cutout, qr, notes }
    var kind: Kind
    var inverted: Bool
    @Environment(ThemeStore.self) private var theme

    static func kind(for emoji: String) -> Kind {
        switch emoji {
        case "gem", "crown", "cool": .plan
        case "rocket", "clamp": .compress
        case "starstruck", "scissors", "camera": .cutout
        case "phone": .qr
        case "notepad", "alarm", "mic", "memo": .notes
        default: .doc
        }
    }

    private var sheet: Color { inverted ? Color.white.opacity(0.96) : Palette.surface2 }
    private var ink: Color { Color(hex: 0x1C1A17) }
    private var line: Color { inverted ? Color(hex: 0x1C1A17).opacity(0.12) : Palette.line }

    var body: some View {
        content
            .padding(10)
            .frame(maxWidth: .infinity)
            .background(sheet, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            .shadow(color: .black.opacity(0.08), radius: 8, y: 4)
            .accessibilityHidden(true)
    }

    @ViewBuilder
    private var content: some View {
        switch kind {
        case .doc:
            VStack(alignment: .leading, spacing: 5) {
                ForEach([0.9, 0.76, 0.84, 0.6], id: \.self) { w in
                    GeometryReader { g in Capsule().fill(line).frame(width: g.size.width * w, height: 4) }.frame(height: 4)
                }
                HStack(spacing: 4) {
                    Image(systemName: "sparkle").font(.system(size: 8, weight: .semibold))
                    Text("Page 2").font(.system(size: 9, weight: .medium))
                }
                .foregroundStyle(theme.onAccentColor)
                .padding(.horizontal, 6).padding(.vertical, 3)
                .background(theme.accentColor, in: RoundedRectangle(cornerRadius: 6))
                .padding(.top, 2)
            }
        case .plan:
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 3) {
                    Image(systemName: "sparkle").font(.system(size: 9, weight: .semibold)).foregroundStyle(theme.accentColor)
                    Text("AI credits").font(.system(size: 10, weight: .medium)).foregroundStyle(inverted ? ink : Palette.ink)
                }
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(line)
                        Capsule().fill(theme.accentColor).frame(width: g.size.width * 0.62)
                    }
                }
                .frame(height: 6)
                Text("310 / 500").font(.system(size: 10, weight: .regular).monospacedDigit())
                    .foregroundStyle(inverted ? ink.opacity(0.7) : Palette.ink2)
            }
        case .compress:
            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .bottom, spacing: 6) {
                    RoundedRectangle(cornerRadius: 3).fill(line).frame(width: 22, height: 44)
                    Image(systemName: "arrow.right").font(.system(size: 9, weight: .semibold)).foregroundStyle(inverted ? ink : Palette.ink2)
                    RoundedRectangle(cornerRadius: 3).fill(theme.accentColor).frame(width: 22, height: 14)
                }
                Text("4.8 MB → 312 KB").font(.system(size: 9, weight: .regular).monospaced())
                    .foregroundStyle(inverted ? ink.opacity(0.7) : Palette.ink2)
            }
        case .cutout:
            ZStack {
                CheckerboardBackground(squareSize: 6).clipShape(RoundedRectangle(cornerRadius: 8))
                RoundedRectangle(cornerRadius: 10).fill(theme.accentColor).frame(width: 30, height: 40)
            }
            .frame(height: 64)
        case .qr:
            QRGlyph().fill(inverted ? ink : Palette.ink).frame(width: 64, height: 64)
        case .notes:
            VStack(alignment: .leading, spacing: 6) {
                ForEach(0..<3, id: \.self) { i in
                    HStack(spacing: 5) {
                        Image(systemName: i == 0 ? "checkmark.square.fill" : "square")
                            .font(.system(size: 10))
                            .foregroundStyle(i == 0 ? theme.accentColor : (inverted ? ink.opacity(0.5) : Palette.ink2))
                        Capsule().fill(line).frame(width: [52, 64, 44][i], height: 4)
                    }
                }
            }
        }
    }
}

/// A fixed, decorative 21×21 QR-like pattern.
nonisolated struct QRGlyph: Shape {
    private static let rows = [
        "111111101011001111111", "100000101101101000001", "101110100110101011101", "101110101001001011101",
        "101110101110101011101", "100000100101001000001", "111111101010101111111", "000000001101100000000",
        "110101110010111010011", "011010001101000101100", "101101111010111011010", "010010000111010100101",
        "111011101010101110011", "000000001011010001010", "111111100110101010110", "100000101001110101001",
        "101110101110001110101", "101110100101101001010", "101110101010110111011", "100000100110001010100",
        "111111101101110101101",
    ]

    func path(in rect: CGRect) -> Path {
        var path = Path()
        let cell = min(rect.width, rect.height) / 21
        for (y, row) in Self.rows.enumerated() {
            for (x, c) in row.enumerated() where c == "1" {
                path.addRect(CGRect(x: rect.minX + CGFloat(x) * cell, y: rect.minY + CGFloat(y) * cell, width: cell, height: cell))
            }
        }
        return path
    }
}
