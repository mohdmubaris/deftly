import SwiftData
import SwiftUI

/// "More" is the settings hub. Sign out and Delete account are easy to find (App Store 5.1.1(v)).
struct MoreView: View {
    @Environment(AuthService.self) private var auth
    @Environment(ThemeStore.self) private var theme
    @Environment(StorageService.self) private var storage
    @Environment(PurchaseService.self) private var purchases
    @Environment(AppState.self) private var appState
    @AppStorage(PrefKey.haptics) private var haptics = true
    @AppStorage(PrefKey.appLock) private var appLock = false
    @AppStorage(PrefKey.taskNotifications) private var taskNotifications = true
    @AppStorage(PrefKey.historySync) private var historySync = false
    @State private var showDeleteAccount = false
    @State private var showDeleteData = false
    @State private var showChangePassword = false
    @State private var confirmSignOut = false

    var body: some View {
        Form {
            accountSection
            plansSection
            AppearanceSection()
            Section {
                Picker(selection: Binding(get: { storage.preferredLocation },
                                          set: { storage.setPreferredLocation($0); HapticBus.shared.selectionChanged() })) {
                    ForEach(StorageLocation.allCases) { loc in Text(loc.title).tag(loc) }
                } label: {
                    Label("Save files to", systemImage: "externaldrive.fill")
                }
                if storage.preferredLocation == .iCloud && !storage.iCloudAvailable && !storage.isResolvingICloud {
                    Text("iCloud Drive isn't available. Files are saved on this iPhone until you sign in to iCloud.")
                        .font(.footnote).foregroundStyle(Palette.warning)
                }
                Toggle(isOn: $historySync) {
                    Label("Sync history with iCloud", systemImage: "icloud")
                }
            } header: {
                Text("Storage")
            } footer: {
                Text("Snapdeft never stores your files on its servers. History sync uses your own iCloud and applies after a restart.")
            }
            Section("Preferences") {
                Toggle(isOn: $haptics) { Label("Haptics", systemImage: "hand.tap.fill") }
                Toggle(isOn: Binding(get: { Analytics.shared.isEnabled }, set: { Analytics.shared.isEnabled = $0 })) {
                    Label("Share anonymous usage stats", systemImage: "chart.bar.fill")
                }
                NavigationLink { NotesSettingsView() } label: {
                    Label("To-do reminders & sounds", systemImage: "bell.and.waves.left.and.right")
                }
                Toggle(isOn: Binding(get: { appLock }, set: { newValue in
                    Task {
                        if newValue {
                            if await AppLock.shared.authenticate(reason: String(localized: "Turn on App Lock")) { appLock = true }
                        } else {
                            appLock = false
                        }
                    }
                })) {
                    Label("App Lock (\(AppLock.shared.biometryName))", systemImage: "faceid")
                }
                Toggle(isOn: Binding(get: { taskNotifications }, set: { newValue in
                    taskNotifications = newValue
                    if newValue { Task { await PushService.shared.requestPermission() } }
                })) {
                    Label("Notify me when tasks finish", systemImage: "bell.badge.fill")
                }
                NavigationLink(value: Route.permissions) {
                    Label("Permissions", systemImage: "checkmark.shield.fill")
                }
                Button {
                    Permissions.openSettings()
                } label: {
                    Label("Language", systemImage: "globe")
                }
                NavigationLink {
                    MyDetailsView()
                } label: {
                    Label("My details (for form auto-fill)", systemImage: "person.text.rectangle")
                }
            }
            Section("About") {
                Link(destination: APIClient.shared.webURL("privacy")) { Label("Privacy Policy", systemImage: "hand.raised.fill") }
                Link(destination: APIClient.shared.webURL("terms")) { Label("Terms of Use", systemImage: "doc.text") }
                NavigationLink { AboutView() } label: { Label("About Snapdeft", systemImage: "info.circle") }
            }
            Section {
                Button(role: .destructive) { showDeleteData = true } label: {
                    Label("Delete data on this device", systemImage: "trash")
                }
            } footer: {
                Text("Removes Snapdeft's files in On My iPhone › Snapdeft, your history, notes and My details. Files in iCloud Drive stay.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(ScreenBackground())
        .navigationTitle("More")
        .sheet(isPresented: $showDeleteAccount) { DeleteAccountView() }
        .sheet(isPresented: $showChangePassword) { ChangePasswordView() }
        .confirmationDialog("Sign out?", isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button("Sign out", role: .destructive) { Task { await auth.signOut() } }
        } message: {
            Text("Your files stay on this iPhone. AI features need you to sign in again.")
        }
        .confirmationDialog("Delete data on this device?", isPresented: $showDeleteData, titleVisibility: .visible) {
            Button("Delete everything on this iPhone", role: .destructive) { deleteLocalData() }
        } message: {
            Text("This permanently deletes Snapdeft's files on this iPhone, your history and My details. It can't be undone.")
        }
    }

    @ViewBuilder
    private var accountSection: some View {
        Section {
            if let account = auth.account {
                HStack(spacing: 14) {
                    SnapdeftLogoTile(accent: theme.accentColor, deep: theme.deepColor, size: 48)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(account.displayName ?? account.email ?? String(localized: "Signed in"))
                            .font(.headline)
                        if let email = account.email { Text(email).font(.subheadline).foregroundStyle(Palette.ink2) }
                    }
                }
                .padding(.vertical, 4)
                if let credits = auth.me?.credits {
                    CreditsMeter(credits: credits, plan: auth.me?.plan)
                }
                if account.usesPassword && !account.isEmailVerified {
                    Button {
                        Task {
                            do {
                                try await auth.resendVerification()
                                appState.showToast(String(localized: "Verification email sent"))
                            } catch { appState.showError(error) }
                        }
                    } label: { Label("Resend verification email", systemImage: "envelope.badge") }
                }
                if account.usesPassword {
                    Button { showChangePassword = true } label: { Label("Change password", systemImage: "key.fill") }
                    if let email = account.email {
                        Button {
                            Task {
                                do {
                                    try await auth.sendPasswordReset(email: email)
                                    appState.showToast(String(localized: "Password reset email sent"))
                                } catch { appState.showError(error) }
                            }
                        } label: { Label("Reset password by email", systemImage: "envelope") }
                    }
                }
                NavigationLink { PasskeysView() } label: {
                    Label("Passkeys", systemImage: "person.badge.key.fill")
                }
                Button { confirmSignOut = true } label: {
                    Label("Sign out", systemImage: "rectangle.portrait.and.arrow.right")
                }
                Button(role: .destructive) { showDeleteAccount = true } label: {
                    Label("Delete account", systemImage: "person.crop.circle.badge.xmark")
                }
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Sign in for AI features").font(.headline)
                    Text("Chat with PDFs, transcribe with speaker names, AI backgrounds — plus colour themes. All on-device tools stay free without an account.")
                        .font(.subheadline).foregroundStyle(Palette.ink2)
                    Button("Sign in") { appState.showSignIn = true }
                        .buttonStyle(.snapdeftPrimary)
                        .padding(.top, 4)
                }
                .padding(.vertical, 6)
                if !auth.isConfigured {
                    Text("Sign-in isn't available right now.").font(.footnote).foregroundStyle(Palette.warning)
                }
            }
        } header: {
            Text("Account")
        }
    }

    private var plansSection: some View {
        Section {
            NavigationLink(value: Route.plans) {
                HStack {
                    Label {
                        Text("Plans & AI credits")
                    } icon: {
                        Image(systemName: "sparkle").foregroundStyle(theme.gradient)
                    }
                    Spacer()
                    Text(purchases.currentPlanID.capitalized).foregroundStyle(Palette.ink2)
                }
            }
        } footer: {
            Text("All tools are free on your iPhone. Plans add AI credits.")
        }
    }

    private func deleteLocalData() {
        LibraryStore.shared.deleteAll()
        StorageService.shared.deleteAllLocalFiles()
        ProfileStore.shared.clear()
        HapticBus.shared.succeeded()
        appState.showToast(String(localized: "Deleted Snapdeft's data on this iPhone"))
    }
}

/// Appearance: Light / Dark / System for everyone; colour presets + "Your colour" when signed in.
struct AppearanceSection: View {
    @Environment(ThemeStore.self) private var theme
    @Environment(AuthService.self) private var auth
    @Environment(AppState.self) private var appState
    @State private var customColor: Color = Color(hex: ColorMath.brandRed)

    var body: some View {
        Section {
            Picker("Appearance", selection: Binding(get: { theme.appearance }, set: { theme.appearance = $0 })) {
                ForEach(AppearanceMode.allCases) { mode in Text(mode.title).tag(mode) }
            }
            .pickerStyle(.segmented)
            .selectionHaptic(trigger: theme.appearance)

            if theme.colorThemesUnlocked {
                LinearGradient(colors: [theme.accentColor, theme.deepColor], startPoint: .leading, endPoint: .trailing)
                    .frame(height: 36)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.chip, style: .continuous))
                    .overlay(Text("Your gradient").font(.caption.weight(.semibold)).foregroundStyle(theme.onAccentColor))
                    .accessibilityHidden(true)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 5), spacing: 12) {
                    ForEach(AccentPreset.presets) { preset in
                        swatch(preset)
                    }
                }
                .padding(.vertical, 4)
                ColorPicker(selection: Binding(get: { customColor }, set: { newValue in
                    customColor = newValue
                    theme.setCustomColor(newValue)
                }), supportsOpacity: false) {
                    Label("Your colour", systemImage: theme.accent == .custom ? "checkmark.circle.fill" : "paintpalette")
                }
            } else {
                Button { appState.showSignIn = true } label: {
                    Label("Sign in to pick a colour theme", systemImage: "paintpalette")
                }
            }
        } header: {
            Text("Appearance")
        }
        .onAppear { customColor = Color(hex: theme.customHex) }
    }

    private func swatch(_ preset: AccentPreset) -> some View {
        let selected = theme.accent == preset
        let hex = preset.hex ?? ColorMath.brandRed
        return Button {
            theme.accent = preset
            HapticBus.shared.selectionChanged()
        } label: {
            Circle()
                .fill(LinearGradient(colors: [Color(hex: hex), Color(hex: ColorMath.mix(hex, 0x000000, 0.5))],
                                     startPoint: .topLeading, endPoint: .bottomTrailing))
                .frame(width: 40, height: 40)
                .overlay {
                    if selected {
                        Image(systemName: "checkmark").font(.headline.weight(.semibold))
                            .foregroundStyle(Color(hex: ColorMath.onAccentHex(hex)))
                    }
                }
                .overlay(Circle().stroke(selected ? Palette.ink : .clear, lineWidth: 2).padding(-3))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(preset.name))
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

struct MyDetailsView: View {
    @Environment(ProfileStore.self) private var store
    @State private var draft = MyDetails()

    var body: some View {
        Form {
            Section {
                TextField("Full name", text: $draft.fullName).textContentType(.name)
                TextField("Email", text: $draft.email).textContentType(.emailAddress).keyboardType(.emailAddress)
                    .textInputAutocapitalization(.never)
                TextField("Phone", text: $draft.phone).textContentType(.telephoneNumber).keyboardType(.phonePad)
                TextField("Address", text: $draft.address, axis: .vertical).textContentType(.fullStreetAddress)
                TextField("City", text: $draft.city).textContentType(.addressCity)
                TextField("Country", text: $draft.country).textContentType(.countryName)
                TextField("Nationality", text: $draft.nationality)
                TextField("Date of birth", text: $draft.dateOfBirth)
            } footer: {
                Text("Stored only on this iPhone. Sent only when you tap Auto-fill on a PDF form.")
            }
            Section {
                Button("Clear my details", role: .destructive) { draft = MyDetails(); store.clear() }
            }
        }
        .navigationTitle("My details")
        .onAppear { draft = store.details }
        .onDisappear { store.update(draft) }
    }
}

struct PermissionsView: View {
    @State private var states: [PermissionKind: PermissionState] = [:]
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        List {
            Section {
                ForEach(PermissionKind.allCases) { kind in
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: kind.symbol).foregroundStyle(.tint).frame(width: 28)
                        VStack(alignment: .leading, spacing: 3) {
                            HStack {
                                Text(kind.title).font(.headline)
                                Spacer()
                                Text(states[kind]?.title ?? "…")
                                    .font(.subheadline.weight(.semibold))
                                    .foregroundStyle(color(for: states[kind]))
                            }
                            Text(kind.reason).font(.footnote).foregroundStyle(Palette.ink2)
                        }
                    }
                    .padding(.vertical, 4)
                    .accessibilityElement(children: .combine)
                }
            } footer: {
                Text("Snapdeft asks for each permission only when a tool needs it.")
            }
            Section {
                Button { Permissions.openSettings() } label: { Label("Open Settings", systemImage: "gear") }
            }
        }
        .navigationTitle("Permissions")
        .task { await reload() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { Task { await reload() } }
        }
    }

    private func reload() async {
        var result: [PermissionKind: PermissionState] = [:]
        for kind in PermissionKind.allCases { result[kind] = await Permissions.state(of: kind) }
        states = result
    }

    private func color(for state: PermissionState?) -> Color {
        switch state {
        case .allowed: Palette.success
        case .limited: Palette.warning
        case .denied: Palette.danger
        default: Palette.ink2
        }
    }
}

struct AboutView: View {
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        List {
            Section {
                VStack(spacing: 10) {
                    SnapdeftLogoTile(accent: theme.accentColor, deep: theme.deepColor, size: 80)
                    Text("Snapdeft").font(.title2.weight(.semibold))
                    Text("Version \(APIClient.appVersion)").font(.subheadline).foregroundStyle(Palette.ink2)
                    Text("Everyday tools, done in a snap. Your files stay yours")
                        .font(.footnote).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
            }
            Section("Operator") {
                Text(verbatim: LegalInfo.operatorLine).font(.footnote).foregroundStyle(Palette.ink2)
            }
            Section("Licences") {
                licence("Firebase iOS SDK", "© Google — Apache License 2.0", "https://github.com/firebase/firebase-ios-sdk")
                licence("Google Sign-In for iOS", "© Google — Apache License 2.0", "https://github.com/google/GoogleSignIn-iOS")
            }
        }
        .navigationTitle("About")
    }

    private func licence(_ name: String, _ detail: String, _ link: String) -> some View {
        Link(destination: URL(string: link)!) {
            VStack(alignment: .leading, spacing: 2) {
                Text(name).foregroundStyle(Palette.ink)
                Text(detail).font(.caption).foregroundStyle(Palette.ink2)
            }
        }
    }
}

/// AI credits meter from `/me` → `credits`.
struct CreditsMeter: View {
    let credits: MeResponse.Credits
    var plan: String?
    @Environment(ThemeStore.self) private var theme

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Label {
                    Text("AI credits")
                } icon: {
                    Image(systemName: "sparkle").foregroundStyle(theme.gradient)
                }
                .font(.subheadline.weight(.semibold))
                Spacer()
                Text((plan ?? credits.plan ?? "free").capitalized)
                    .font(.caption.weight(.semibold))
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(theme.accentColor.opacity(0.12), in: Capsule())
            }
            if credits.unlimited {
                Text("Unlimited AI credits").font(.footnote).foregroundStyle(Palette.ink2)
            } else if let left = credits.left, let limit = credits.limit {
                ProgressView(value: credits.fractionUsed)
                    .tint(theme.accentColor)
                Group {
                    if credits.period == "month" {
                        Text("\(left) of \(limit) AI credits left this month")
                    } else {
                        Text("\(left) of \(limit) AI credits left today")
                    }
                }
                .font(.footnote).foregroundStyle(Palette.ink2)
                if let reset = credits.resetDate {
                    Text("Resets \(reset, format: .relative(presentation: .named))")
                        .font(.caption).foregroundStyle(Palette.ink2)
                }
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}
