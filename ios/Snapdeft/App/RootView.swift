import Combine
import QuickLook
import SwiftUI

struct RootView: View {
    @Bindable var appState: AppState
    @Environment(ThemeStore.self) private var theme
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(PrefKey.onboarded) private var onboarded = false
    @State private var showSplash = true

    var body: some View {
        ZStack {
            tabs
            if showSplash {
                SplashView { withAnimation(.smooth(duration: 0.35)) { showSplash = false } }
                    .transition(.opacity)
                    .zIndex(2)
            }
        }
        .tint(theme.accentColor)
        .preferredColorScheme(theme.appearance.colorScheme)
        .overlay(alignment: .top) { toastView }
        .fullScreenCover(isPresented: Binding(get: { !onboarded && !showSplash },
                                              set: { if !$0 { onboarded = true } })) {
            OnboardingView { onboarded = true }
        }
        .sheet(isPresented: $appState.showSignIn) {
            SignInSheet()
        }
        .sheet(isPresented: $appState.showPaywall) {
            NavigationStack { PlansView(isSheet: true) }
        }
        .quickLookPreview($appState.previewURL)
        .snapdeftHaptics(HapticBus.shared)
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .active:
                AppLock.shared.showWindowIfLocked()
                Task { await AppLock.shared.unlock() }
                if let url = DeepLinkHandoff.takePending() { appState.open(url: url) }
                appState.importShareInbox()
                Task {
                    await RemoteConfigService.shared.refreshIfNeeded()
                    await AuthService.shared.reload()
                    await BoardReminders.sync(mayAsk: true)
                }
            case .background:
                AppLock.shared.lockIfNeeded()
            default:
                break
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: .snapdeftOpenDeepLink).receive(on: RunLoop.main)) { note in
            _ = DeepLinkHandoff.takePending()
            if let string = note.userInfo?["url"] as? String, let url = URL(string: string) {
                appState.open(url: url)
            }
        }
        .task {
            await StorageService.shared.prepare()
            await RemoteConfigService.shared.refreshIfNeeded()
            LibraryStore.shared.updateWidgetSnapshot()
        }
        #if DEBUG
        // Store pictures (ios/scripts/shots.sh): `-shot tools/scanner` opens that screen.
        .task {
            if let place = UserDefaults.standard.string(forKey: "shot"), let url = URL(string: "snapdeft://\(place)") {
                appState.open(url: url)
            }
        }
        #endif
    }

    private var tabs: some View {
        TabView(selection: $appState.selectedTab) {
            Tab("Home", systemImage: "house.fill", value: AppTab.home) {
                NavigationStack(path: $appState.homePath) {
                    HomeView().routes()
                }
            }
            Tab("Tools", systemImage: "square.grid.2x2.fill", value: AppTab.tools) {
                NavigationStack(path: $appState.toolsPath) {
                    ToolsView().routes()
                }
            }
            Tab("Library", systemImage: "folder.fill", value: AppTab.library) {
                NavigationStack(path: $appState.libraryPath) {
                    LibraryView().routes()
                }
            }
            Tab("More", systemImage: "ellipsis.circle.fill", value: AppTab.more) {
                NavigationStack(path: $appState.morePath) {
                    MoreView().routes()
                }
            }
            Tab("Search", systemImage: "magnifyingglass", value: AppTab.search, role: .search) {
                NavigationStack {
                    SearchView().routes()
                }
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .tabViewBottomAccessory {
            ActivityAccessory()
        }
    }

    @ViewBuilder
    private var toastView: some View {
        if let toast = appState.toast {
            HStack(spacing: 10) {
                Image(systemName: toast.symbol)
                    .foregroundStyle(toast.isError ? Palette.danger : Palette.success)
                    .symbolEffect(.bounce, value: toast.id)
                Text(toast.text).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.ink)
                    .lineLimit(3)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .glassEffect(.regular, in: Capsule())
            .padding(.horizontal, 20)
            .padding(.top, 8)
            .transition(.move(edge: .top).combined(with: .opacity))
            .onTapGesture { withAnimation { appState.toast = nil } }
            .accessibilityAddTraits(.isStaticText)
        }
    }
}

extension View {
    /// Destinations shared by every tab's NavigationStack.
    func routes() -> some View {
        navigationDestination(for: Route.self) { route in
            switch route {
            case .tool(let tool): ToolScreen(tool: tool)
            case .plans: PlansView(isSheet: false)
            case .permissions: PermissionsView()
            }
        }
    }
}

/// Bottom accessory above the Liquid Glass tab bar: active recording / compression mini bar,
/// otherwise quick actions.
struct ActivityAccessory: View {
    @Environment(RecorderEngine.self) private var recorder
    @Environment(CompressionQueue.self) private var queue
    @Environment(AppState.self) private var appState
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        Group {
            if recorder.isRecording {
                HStack(spacing: 10) {
                    RippleDot(color: Palette.danger, size: 8, active: !recorder.isPaused)
                    Text(TimeFormat.clock(recorder.elapsed))
                        .font(.subheadline.monospacedDigit().weight(.semibold))
                        .contentTransition(.numericText())
                    WaveformBars(levels: Array(recorder.levels.suffix(16)), color: theme.accentColor, barWidth: 2, spacing: 2)
                        .frame(height: 18)
                    Spacer(minLength: 4)
                    Button {
                        recorder.togglePause()
                    } label: {
                        Image(systemName: recorder.isPaused ? "play.fill" : "pause.fill")
                            .contentTransition(.symbolEffect(.replace))
                    }
                    .accessibilityLabel(recorder.isPaused ? Text("Resume") : Text("Pause"))
                    Button {
                        Task { await recorder.stop() }
                    } label: {
                        Image(systemName: "stop.fill").foregroundStyle(Palette.danger)
                    }
                    .accessibilityLabel(Text("Stop recording"))
                }
                .contentShape(Rectangle())
                .onTapGesture { appState.open(.tool(.recorder, preset: nil)) }
            } else if queue.isRunning {
                HStack(spacing: 10) {
                    ProgressRing(progress: queue.overallProgress, lineWidth: 3).frame(width: 20, height: 20)
                    Text("Compressing \(queue.currentIndex + 1) of \(queue.items.count)")
                        .font(.subheadline.weight(.semibold))
                    Spacer()
                    Text("\(Int(queue.overallProgress * 100))%")
                        .font(.subheadline.monospacedDigit())
                        .contentTransition(.numericText())
                }
                .contentShape(Rectangle())
                .onTapGesture { appState.open(.tool(.compressor, preset: nil)) }
            } else {
                HStack(spacing: 16) {
                    Button { appState.open(.tool(.scanner, preset: "camera")) } label: {
                        Label("Scan", systemImage: "doc.viewfinder")
                    }
                    Button { appState.open(.tool(.qr, preset: nil)) } label: {
                        Label("QR", systemImage: "qrcode.viewfinder")
                    }
                    Button { appState.open(.tool(.recorder, preset: nil)) } label: {
                        Label("Record", systemImage: "mic.fill")
                    }
                }
                .font(.subheadline.weight(.semibold))
                .labelStyle(.titleAndIcon)
            }
        }
        .padding(.horizontal, 14)
    }
}
