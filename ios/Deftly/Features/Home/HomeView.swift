import SwiftData
import SwiftUI

struct HomeView: View {
    @Environment(ThemeStore.self) private var theme
    @Environment(AuthService.self) private var auth
    @Environment(RemoteConfigService.self) private var remote
    @Environment(AppState.self) private var appState
    @Query(sort: \LibraryItem.createdAt, order: .reverse) private var items: [LibraryItem]

    private let columns = [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                header
                if remote.config.maintenance {
                    Callout(symbol: "wrench.and.screwdriver.fill",
                            text: "Deftly's online features are under maintenance. On-device tools work as usual.",
                            tint: Palette.warning)
                }
                if remote.config.banner.enabled, !remote.config.banner.text.isEmpty {
                    bannerView
                }
                ScanHeroCard()
                if !remote.config.promos.isEmpty {
                    PromoCarousel(promos: remote.config.promos)
                }
                SectionHeader(title: "Tools")
                LazyVGrid(columns: columns, spacing: 22) {
                    ForEach(DeftlyTool.allCases) { tool in
                        NavigationLink(value: Route.tool(tool)) {
                            ToolCard(tool: tool, badge: remote.config.badge(for: tool),
                                     disabled: !remote.config.isEnabled(tool), hasAI: tool.hasAIFeatures)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.top, 8)
                recents
                tipCard
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 32)
        }
        .background {
            ZStack(alignment: .top) {
                Palette.paper.ignoresSafeArea()
                AuroraBackground(accent: theme.accentColor)
                    .frame(height: 420)
                    .mask(LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom))
            }
        }
        .navigationTitle("Deftly")
        .toolbarTitleDisplayMode(.inlineLarge)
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
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(greeting)
                    .font(.title.weight(.bold))
                    .foregroundStyle(Palette.ink)
                Text("Everyday tools, done deftly.")
                    .font(.subheadline)
                    .foregroundStyle(Palette.ink2)
            }
            Spacer()
            FluentEmoji(asset: Emoji.wave.0, fallback: Emoji.wave.1, size: 52)
                .floating(amplitude: 3, period: 3)
        }
        .padding(.top, 8)
    }

    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: Date())
        let part: String
        switch hour {
        case 5..<12: part = String(localized: "Good morning")
        case 12..<17: part = String(localized: "Good afternoon")
        default: part = String(localized: "Good evening")
        }
        if let name = auth.account?.firstName { return "👋 \(part), \(name)" }
        return "👋 \(part)"
    }

    private var bannerView: some View {
        Button {
            if let link = remote.config.banner.url, let url = URL(string: link) {
                if !appState.open(url: url) { UIApplication.shared.open(url) }
            }
        } label: {
            Callout(symbol: "megaphone.fill", text: LocalizedStringKey(remote.config.banner.text), tint: theme.accentColor)
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private var recents: some View {
        if !items.isEmpty {
            SectionHeader(title: "Recents", trailing: "See all") { appState.selectedTab = .library }
            VStack(spacing: 0) {
                ForEach(items.prefix(5)) { item in
                    LibraryRow(item: item)
                        .padding(.vertical, 8)
                    if item.id != items.prefix(5).last?.id { Divider() }
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 6)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
        }
    }

    private var tipCard: some View {
        let tips: [LocalizedStringKey] = [
            "Tip: long-press the Deftly icon for quick actions.",
            "Tip: add the Scan QR control to Control Center.",
            "Tip: \"Fit under 16 MB\" makes any video WhatsApp-ready.",
            "Tip: transcription on your iPhone is free — no AI credits needed.",
            "Tip: turn on App Lock in More to protect your files with Face ID.",
        ]
        let day = Calendar.current.ordinality(of: .day, in: .year, for: Date()) ?? 0
        return Callout(symbol: "lightbulb.fill", text: tips[day % tips.count], tint: Palette.warning)
    }
}

extension DeftlyTool {
    /// Tools that offer at least one AI feature (marked with the sparkle).
    var hasAIFeatures: Bool {
        switch self {
        case .scanner, .qr, .background, .recorder: true
        case .compressor, .converter: false
        }
    }
}

/// Big "Scan" hero: black band, rotating gradient ring, logo tile and a gradient CTA.
struct ScanHeroCard: View {
    @Environment(ThemeStore.self) private var theme
    @Environment(AppState.self) private var appState

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 14) {
                DeftlyLogoTile(accent: theme.accentColor, deep: theme.deepColor, size: 56)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Scan anything").font(.title2.weight(.bold)).foregroundStyle(.white)
                    Text("Documents to PDF, in two taps. Free, on your iPhone.")
                        .font(.subheadline).foregroundStyle(.white.opacity(0.75))
                }
            }
            Button {
                appState.open(.tool(.scanner, preset: "camera"))
            } label: {
                Label("Scan", systemImage: "doc.viewfinder")
            }
            .buttonStyle(.deftlyPrimary)
            .breathing(color: theme.accentColor)
        }
        .padding(20)
        .background(Palette.black, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        .overlay(RotatingGradientRing(accent: theme.accentColor, cornerRadius: 28, lineWidth: 2))
        .tintedShadow(theme.accentColor, opacity: 0.2, radius: 20, y: 10)
    }
}

/// Promo banners from `/config` → `promos`: vivid gradient cards with a 3D emoji spilling out.
struct PromoCarousel: View {
    var promos: [RemoteConfig.Promo]
    @Environment(ThemeStore.self) private var theme
    @Environment(AppState.self) private var appState

    var body: some View {
        ScrollView(.horizontal) {
            LazyHStack(spacing: 14) {
                ForEach(promos) { promo in
                    card(promo)
                        .containerRelativeFrame(.horizontal, count: 1, spacing: 14)
                }
            }
            .scrollTargetLayout()
            .padding(.vertical, 18)
        }
        .scrollTargetBehavior(.viewAligned)
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
    }

    private func card(_ promo: RemoteConfig.Promo) -> some View {
        let colors = (promo.colors ?? []).compactMap(ColorMath.parseHex).map { Color(hex: $0) }
        let fill = colors.count >= 2
            ? LinearGradient(colors: colors, startPoint: .topLeading, endPoint: .bottomTrailing)
            : theme.gradient
        let emoji = Self.emoji(for: promo.emoji)
        return Button {
            if let link = promo.url, let url = URL(string: link) {
                if !appState.open(url: url) { UIApplication.shared.open(url) }
            }
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                Text(promo.title).font(.title3.weight(.bold)).foregroundStyle(.white).lineLimit(2)
                Text(promo.subtitle).font(.subheadline).foregroundStyle(.white.opacity(0.85)).lineLimit(2)
                Spacer(minLength: 8)
                if !promo.cta.isEmpty {
                    Text(promo.cta)
                        .font(.subheadline.weight(.bold))
                        .padding(.horizontal, 14).padding(.vertical, 8)
                        .background(.white, in: Capsule())
                        .foregroundStyle(Palette.black)
                }
            }
            .padding(18)
            .padding(.trailing, 70)
            .frame(maxWidth: .infinity, minHeight: 150, alignment: .topLeading)
            .background(fill, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .overlay(alignment: .trailing) {
                FluentEmoji(asset: emoji.0, fallback: emoji.1, size: 96)
                    .floating(amplitude: 4, period: 5)
                    .offset(x: 6, y: -18)
            }
        }
        .buttonStyle(.plain)
    }

    static func emoji(for key: String?) -> (String, String) {
        if let key, let tool = DeftlyTool(rawValue: key) { return (tool.emojiAsset, tool.emoji) }
        switch key {
        case "party": return Emoji.party
        case "locked": return Emoji.locked
        case "wave": return Emoji.wave
        default: return Emoji.sparkles
        }
    }
}
