import SwiftUI

/// Splash (design v3): continues the static launch screen — flat accent fill, the white mark,
/// no logo animation — then fades into the app.
struct SplashView: View {
    var onFinished: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Color.dynamic(light: ColorMath.brandRed, dark: ColorMath.brandRedDark).ignoresSafeArea()
            SnapdeftMark(color: .white)
                .frame(width: 120, height: 120)
        }
        .task {
            try? await Task.sleep(for: .milliseconds(reduceMotion ? 150 : 450))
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
        Page(id: 0, emoji: Emoji.wave, title: "Hi, I'm Snapdeft",
             text: "Six everyday tools in one app: scan & PDF, QR codes, cut-outs, compressor, voice recorder and image converter."),
        Page(id: 1, emoji: Emoji.locked, title: "Your files stay yours",
             text: "Everything is saved on your iPhone or in your own iCloud Drive. Every on-device tool is free, with no limits."),
        Page(id: 2, emoji: Emoji.sparkles, title: "AI when you want it",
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
                                .font(.largeTitle.weight(.semibold))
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
                .buttonStyle(.snapdeftPrimary)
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
                SnapdeftMark(color: .white).frame(width: 96, height: 96)
                Text("Snapdeft is locked").font(.title2.weight(.semibold)).foregroundStyle(.white)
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
