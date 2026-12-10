import SwiftUI

/// Animated splash (DESIGN.md v2): red → dark-red gradient, white mark scales 0.85 → 1 and the
/// sparkle twinkles twice (~900 ms), then fades into the app. Picks up from the static
/// `UILaunchScreen` (same red background).
struct SplashView: View {
    var onFinished: () -> Void
    @Environment(ThemeStore.self) private var theme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var markScale: CGFloat = 0.85
    @State private var sparkle: CGFloat = 1

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: ColorMath.brandRed), Color(hex: 0x7A0A16)],
                           startPoint: .topLeading, endPoint: .bottomTrailing)
                .ignoresSafeArea()
            DeftlyMark(color: .white, sparkleScale: sparkle)
                .frame(width: 132, height: 132)
                .scaleEffect(markScale)
        }
        .task {
            if reduceMotion {
                try? await Task.sleep(for: .milliseconds(250))
                onFinished()
                return
            }
            withAnimation(.smooth(duration: 0.45)) { markScale = 1 }
            for _ in 0..<2 {
                withAnimation(.easeOut(duration: 0.11)) { sparkle = 1.35 }
                try? await Task.sleep(for: .milliseconds(110))
                withAnimation(.easeIn(duration: 0.11)) { sparkle = 0.9 }
                try? await Task.sleep(for: .milliseconds(110))
            }
            withAnimation(.easeOut(duration: 0.1)) { sparkle = 1 }
            try? await Task.sleep(for: .milliseconds(460))
            onFinished()
        }
        .accessibilityHidden(true)
    }
}

/// Three onboarding pages, shown once.
struct OnboardingView: View {
    var onDone: () -> Void
    @Environment(ThemeStore.self) private var theme
    @State private var page = 0

    private struct Page: Identifiable {
        let id: Int
        let emoji: (String, String)
        let title: LocalizedStringKey
        let text: LocalizedStringKey
    }

    private let pages: [Page] = [
        Page(id: 0, emoji: Emoji.wave, title: "Hi, I'm Deftly 👋",
             text: "Six everyday tools in one app: scan & PDF, QR codes, cut-outs, compressor, voice recorder and image converter."),
        Page(id: 1, emoji: Emoji.locked, title: "Your files stay yours 🔒",
             text: "Everything is saved on your iPhone or in your own iCloud Drive. Every on-device tool is free, with no limits."),
        Page(id: 2, emoji: Emoji.sparkles, title: "AI when you want it ✨",
             text: "Chat with a PDF, transcribe with speaker names, summarise meetings. AI features use AI credits — look for the sparkle."),
    ]

    var body: some View {
        ZStack {
            AuroraBackground(accent: theme.accentColor)
            Palette.paper.opacity(0.55).ignoresSafeArea()
            VStack(spacing: 24) {
                TabView(selection: $page) {
                    ForEach(pages) { p in
                        VStack(spacing: 20) {
                            Spacer()
                            FluentEmoji(asset: p.emoji.0, fallback: p.emoji.1, size: 140)
                                .floating(amplitude: 6, period: 5)
                            Text(p.title)
                                .font(.largeTitle.weight(.bold))
                                .multilineTextAlignment(.center)
                                .foregroundStyle(Palette.ink)
                            Text(p.text)
                                .font(.body)
                                .multilineTextAlignment(.center)
                                .foregroundStyle(Palette.ink2)
                                .padding(.horizontal, 32)
                            Spacer()
                        }
                        .tag(p.id)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .always))
                .selectionHaptic(trigger: page)

                Button(page < pages.count - 1 ? LocalizedStringKey("Next") : LocalizedStringKey("Get started")) {
                    if page < pages.count - 1 {
                        withAnimation(.smooth) { page += 1 }
                    } else {
                        onDone()
                    }
                }
                .buttonStyle(.deftlyPrimary)
                .padding(.horizontal, 24)
                .padding(.bottom, 24)
            }
        }
    }
}

/// Shown in the App Lock window.
struct AppLockScreen: View {
    @Environment(ThemeStore.self) private var theme
    @Environment(AppLock.self) private var lock

    var body: some View {
        ZStack {
            LinearGradient(colors: [theme.accentColor, theme.deepColor], startPoint: .topLeading, endPoint: .bottomTrailing)
                .ignoresSafeArea()
            VStack(spacing: 20) {
                DeftlyMark(color: .white).frame(width: 96, height: 96)
                Text("Deftly is locked 🔒").font(.title2.weight(.bold)).foregroundStyle(.white)
                Button {
                    Task { await lock.unlock() }
                } label: {
                    Label("Unlock with \(lock.biometryName)", systemImage: "faceid")
                        .font(.headline)
                        .padding(.horizontal, 8)
                }
                .buttonStyle(.glass)
                .controlSize(.large)
                .disabled(lock.isAuthenticating)
            }
        }
    }
}
