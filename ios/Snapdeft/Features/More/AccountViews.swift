import AuthenticationServices
import StoreKit
import SwiftUI

/// Sign in with Apple (next to Google, per App Store rules) and email/password.
struct SignInSheet: View {
    @Environment(AuthService.self) private var auth
    @Environment(ThemeStore.self) private var theme
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme
    @State private var mode: Mode = .signIn
    @State private var email = ""
    @State private var password = ""
    @State private var working = false
    @State private var message: String?

    enum Mode: Hashable { case signIn, signUp }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    SnapdeftLogoTile(accent: theme.accentColor, deep: theme.deepColor, size: 72)
                        .padding(.top, 12)
                    Text("Sign in to Snapdeft").font(.title2.weight(.semibold))
                    Text("Unlock AI features and colour themes. Your files stay on your iPhone either way")
                        .font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)

                    if !auth.isConfigured {
                        Callout(symbol: "exclamationmark.triangle.fill",
                                text: "Sign-in isn't available right now. All on-device tools keep working.",
                                tint: Palette.warning)
                    }

                    Button {
                        run {
                            do {
                                try await PasskeyService.shared.signIn()
                                if auth.isSignedIn { finish() }
                            } catch PasskeyService.Failure.cancelled {
                                return
                            }
                        }
                    } label: {
                        Label("Sign in with a passkey", systemImage: "person.badge.key.fill")
                            .font(.headline)
                            .frame(maxWidth: .infinity, minHeight: 50)
                    }
                    .buttonStyle(.snapdeftPrimary)
                    .disabled(!auth.isConfigured || working)

                    SignInWithAppleButton(.signIn) { request in
                        auth.prepareAppleRequest(request)
                    } onCompletion: { result in
                        run { if try await auth.handleApple(result) { finish() } }
                    }
                    .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
                    .frame(height: 50)
                    .clipShape(Capsule())
                    .disabled(!auth.isConfigured || working)

                    Button {
                        run {
                            try await auth.signInWithGoogle()
                            if auth.isSignedIn { finish() }
                        }
                    } label: {
                        HStack(spacing: 10) {
                            Text("G").font(.headline.weight(.semibold)).foregroundStyle(.blue)
                            Text("Continue with Google").font(.headline)
                        }
                        .frame(maxWidth: .infinity, minHeight: 50)
                        .foregroundStyle(Palette.ink)
                        .background(Palette.surface, in: Capsule())
                        .overlay(Capsule().stroke(Palette.line, lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .disabled(!auth.isConfigured || working)

                    HStack {
                        Rectangle().fill(Palette.line).frame(height: 1)
                        Text("or").font(.footnote).foregroundStyle(Palette.ink2)
                        Rectangle().fill(Palette.line).frame(height: 1)
                    }

                    Picker("Mode", selection: $mode) {
                        Text("Sign in").tag(Mode.signIn)
                        Text("Create account").tag(Mode.signUp)
                    }
                    .pickerStyle(.segmented)

                    VStack(spacing: 12) {
                        TextField("Email", text: $email)
                            .textContentType(.emailAddress)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("Password", text: $password)
                            .textContentType(mode == .signUp ? .newPassword : .password)
                    }
                    .textFieldStyle(.roundedBorder)

                    Button(mode == .signIn ? LocalizedStringKey("Sign in") : LocalizedStringKey("Create account")) {
                        run {
                            if mode == .signIn {
                                try await auth.signIn(email: email, password: password)
                            } else {
                                try await auth.signUp(email: email, password: password)
                                appState.showToast(String(localized: "Account created — check your inbox to verify your email"))
                            }
                            finish()
                        }
                    }
                    .buttonStyle(.snapdeftPrimary)
                    .disabled(!auth.isConfigured || working || !email.contains("@") || password.count < 6)

                    if mode == .signIn {
                        Button("Forgot password?") {
                            run {
                                try await auth.sendPasswordReset(email: email)
                                message = String(localized: "Check your inbox for a reset link.")
                            }
                        }
                        .font(.subheadline)
                        .disabled(!email.contains("@") || working)
                    }

                    if let message {
                        Text(message).font(.footnote).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                    }
                    if working { LensLoader(accent: theme.accentColor, size: 40) }
                }
                .padding(24)
            }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Not now") { dismiss() }
                }
            }
        }
        .presentationDetents([.large])
    }

    private func run(_ action: @escaping () async throws -> Void) {
        working = true
        message = nil
        Task {
            do {
                try await action()
            } catch {
                message = error.localizedDescription
                HapticBus.shared.failed()
            }
            working = false
        }
    }

    private func finish() {
        appState.showToast(String(localized: "You're signed in"))
        dismiss()
    }
}

struct ChangePasswordView: View {
    @Environment(AuthService.self) private var auth
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @State private var current = ""
    @State private var new = ""
    @State private var working = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                SecureField("Current password", text: $current).textContentType(.password)
                SecureField("New password (6+ characters)", text: $new).textContentType(.newPassword)
                if let error { Text(error).foregroundStyle(Palette.danger).font(.footnote) }
            }
            .navigationTitle("Change password")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        working = true
                        Task {
                            do {
                                try await auth.changePassword(current: current, new: new)
                                appState.showToast(String(localized: "Password changed"))
                                dismiss()
                            } catch {
                                self.error = error.localizedDescription
                            }
                            working = false
                        }
                    }
                    .disabled(working || current.isEmpty || new.count < 6)
                }
            }
        }
    }
}

/// Delete account with a typed "DELETE" confirmation → `DELETE /api/v1/me` → local sign-out.
struct DeleteAccountView: View {
    @Environment(AuthService.self) private var auth
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme
    @State private var typed = ""
    @State private var working = false
    @State private var error: String?
    @State private var appleCode: String?

    private var confirmed: Bool { typed.trimmingCharacters(in: .whitespaces) == "DELETE" }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("This permanently deletes your Snapdeft account, AI credits and registered devices. Files on your iPhone and in iCloud Drive stay where they are. This can't be undone.")
                        .font(.subheadline)
                }
                if auth.account?.usesApple == true {
                    Section {
                        if appleCode == nil {
                            SignInWithAppleButton(.continue) { request in
                                request.requestedScopes = []
                            } onCompletion: { result in
                                appleCode = auth.appleAuthorizationCode(from: result)
                            }
                            .signInWithAppleButtonStyle(colorScheme == .dark ? .white : .black)
                            .frame(height: 44)
                        } else {
                            Label("Confirmed with Apple", systemImage: "checkmark.circle.fill").foregroundStyle(Palette.success)
                        }
                    } footer: {
                        Text("Confirm with Apple so Snapdeft can also revoke its Sign in with Apple access.")
                    }
                }
                Section {
                    TextField("Type DELETE to confirm", text: $typed)
                        .textInputAutocapitalization(.characters)
                        .autocorrectionDisabled()
                } footer: {
                    if let error { Text(error).foregroundStyle(Palette.danger) }
                }
                Section {
                    Button(role: .destructive) {
                        working = true
                        error = nil
                        Task {
                            do {
                                try await auth.deleteAccount(appleAuthorizationCode: appleCode)
                                appState.showToast(String(localized: "Your account was deleted"))
                                dismiss()
                            } catch {
                                self.error = error.localizedDescription
                                HapticBus.shared.failed()
                            }
                            working = false
                        }
                    } label: {
                        HStack {
                            Text("Delete my account")
                            Spacer()
                            if working { ProgressView() }
                        }
                    }
                    .disabled(!confirmed || working)
                }
            }
            .navigationTitle("Delete account")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            }
        }
    }
}

/// Plans & paywall (StoreKit 2). AI credits only — every on-device tool is free.
struct PlansView: View {
    var isSheet: Bool
    @Environment(PurchaseService.self) private var purchases
    @Environment(RemoteConfigService.self) private var remote
    @Environment(AuthService.self) private var auth
    @Environment(ThemeStore.self) private var theme
    @Environment(AppState.self) private var appState
    @Environment(\.dismiss) private var dismiss
    @State private var yearly = false
    @State private var buying: String?

    private var plans: RemoteConfig.Plans { remote.config.plans }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                FluentEmoji(key: .sparkles, size: 84)
                    .floating(amplitude: 4, period: 4)
                Text("More AI credits").font(.title.weight(.semibold))
                Text("Every on-device tool is free and unlimited. Plans add AI credits for chat with PDF, AI OCR, form auto-fill, transcription with speaker names, summaries, voice to-dos and AI backgrounds.")
                    .font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                if let credits = auth.me?.credits {
                    CreditsMeter(credits: credits, plan: auth.me?.plan)
                        .padding(14)
                        .background(Palette.surface, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
                }
                Picker("Billing", selection: $yearly) {
                    Text("Monthly").tag(false)
                    Text("Yearly").tag(true)
                }
                .pickerStyle(.segmented)

                freeCard
                paidCard(id: "plus", plan: plans.plus, highlighted: true)
                paidCard(id: "pro", plan: plans.pro, highlighted: false)
                creditPack

                Text("1 AI credit = one AI action (a PDF chat message, an OCR page, a form auto-fill, a summary, a voice to-do, a background removal or an AI background). Transcription uses 1 credit per started 10 minutes.")
                    .font(.caption).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)

                if let error = purchases.lastError {
                    Text("\(error)").font(.footnote).foregroundStyle(Palette.danger).multilineTextAlignment(.center)
                }

                Button("Restore purchases") { Task { await purchases.restore() } }
                    .font(.subheadline.weight(.semibold))
                Text("Payment is charged to your Apple Account at confirmation. Subscriptions renew automatically at the same price unless cancelled at least 24 hours before the end of the current period. Manage or cancel in Settings › Apple Account › Subscriptions. Prices include any applicable taxes.")
                    .font(.caption2).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
                HStack(spacing: 20) {
                    Link("Terms of Use", destination: APIClient.shared.webURL("terms"))
                    Link("Privacy Policy", destination: APIClient.shared.webURL("privacy"))
                }
                .font(.footnote)
                Text(verbatim: LegalInfo.operatorLine)
                    .font(.caption2).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)
            }
            .padding(20)
        }
        .background(ScreenBackground())
        .navigationTitle("Plans")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if isSheet {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
        }
        .task {
            Analytics.shared.track(.pageview, path: "/pricing")
            await purchases.loadProducts()
        }
    }

    private var freeCard: some View {
        planShell(id: "free", highlighted: false) {
            HStack {
                Text("Free").font(.title3.weight(.semibold))
                Spacer()
                Text(Double(0), format: .currency(code: plans.currency)).font(.headline)
            }
            ForEach(plans.freePerks, id: \.self) { perk in
                Label(perk, systemImage: "checkmark").font(.subheadline).foregroundStyle(Palette.ink2)
            }
        }
    }

    private func paidCard(id: String, plan: RemoteConfig.PaidPlan, highlighted: Bool) -> some View {
        let ids = RemoteConfig.Plans.productIDs[id]
        let productID = yearly ? ids?.yearly : ids?.monthly
        let product = purchases.product(id: productID)
        let isCurrent = purchases.currentPlanID == id
        return planShell(id: id, highlighted: highlighted || isCurrent) {
            HStack(alignment: .firstTextBaseline) {
                Text(plan.name).font(.title3.weight(.semibold))
                AIBadge(compact: true)
                Spacer()
                if let product {
                    Text(product.displayPrice).font(.headline)
                } else {
                    Text(yearly ? plan.yearly : plan.monthly, format: .currency(code: plans.currency)).font(.headline)
                }
                Text(yearly ? "/yr" : "/mo").font(.caption).foregroundStyle(Palette.ink2)
            }
            if !plan.tagline.isEmpty { Text(plan.tagline).font(.subheadline).foregroundStyle(Palette.ink2) }
            Label("\(plan.creditsPerMonth) AI credits a month", systemImage: "sparkle").font(.subheadline.weight(.semibold))
            ForEach(plan.perks, id: \.self) { perk in
                Label(perk, systemImage: "checkmark").font(.subheadline).foregroundStyle(Palette.ink2)
            }
            if isCurrent {
                Text("Your plan").font(.subheadline.weight(.semibold)).foregroundStyle(Palette.success)
            } else if !plans.purchasesEnabled {
                Text("Coming soon").font(.subheadline.weight(.semibold)).foregroundStyle(Palette.ink2)
            } else if let product {
                buyButton(product, title: "Choose \(plan.name)", toast: String(localized: "Welcome to \(plan.name)"))
            } else {
                Text("Not available in the App Store yet.").font(.footnote).foregroundStyle(Palette.ink2)
            }
        }
    }

    @ViewBuilder
    private var creditPack: some View {
        if plans.purchasesEnabled, let pack = purchases.product(id: PurchaseService.creditPackID) {
            planShell(id: "credits", highlighted: false) {
                HStack {
                    Label("100 AI credits", systemImage: "sparkles").font(.headline)
                    Spacer()
                    Text(pack.displayPrice).font(.headline)
                }
                Text("A one-time top-up. Credits never expire.").font(.footnote).foregroundStyle(Palette.ink2)
                buyButton(pack, title: "Buy 100 credits", toast: String(localized: "100 AI credits added"))
            }
        }
    }

    private func buyButton(_ product: Product, title: LocalizedStringKey, toast: String) -> some View {
        Button {
            guard auth.isSignedIn else { appState.showSignIn = true; return }
            buying = product.id
            Task {
                if await purchases.purchase(product) { appState.showToast(toast) }
                buying = nil
            }
        } label: {
            HStack {
                Text(title)
                if buying == product.id { ProgressView().tint(.white) }
            }
        }
        .buttonStyle(.snapdeftPrimary)
        .disabled(buying != nil)
    }

    private func planShell<C: View>(id: String, highlighted: Bool, @ViewBuilder content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10, content: content)
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 28, style: .continuous)
                    .stroke(highlighted ? AnyShapeStyle(theme.gradient) : AnyShapeStyle(Palette.line),
                            lineWidth: highlighted ? 2 : 0.5)
            }
    }
}

/// More › Account › Passkeys: list, add, remove.
struct PasskeysView: View {
    @Environment(AppState.self) private var appState
    @State private var service = PasskeyService.shared
    @State private var working = false
    @State private var confirmRemove: PasskeyInfo?

    var body: some View {
        List {
            Section {
                if service.passkeys.isEmpty {
                    Text("No passkeys yet. Add one to sign in with Face ID — no password needed.")
                        .font(.subheadline).foregroundStyle(Palette.ink2)
                }
                ForEach(service.passkeys) { key in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(key.name).font(.headline)
                        Text("Added \(Self.date(key.createdAt))").font(.caption).foregroundStyle(Palette.ink2)
                    }
                    .swipeActions {
                        Button(role: .destructive) { confirmRemove = key } label: { Label("Remove", systemImage: "trash") }
                    }
                }
            } footer: {
                Text("Passkeys are stored in your iCloud Keychain. Snapdeft's server only keeps the public key.")
            }
            Section {
                Button {
                    working = true
                    Task {
                        do {
                            try await service.add(name: UIDevice.current.name)
                            appState.showToast(String(localized: "Passkey added"))
                        } catch PasskeyService.Failure.cancelled {
                        } catch {
                            appState.showError(error)
                        }
                        working = false
                    }
                } label: {
                    HStack { Label("Add a passkey", systemImage: "plus.circle.fill"); Spacer(); if working { ProgressView() } }
                }
                .disabled(working)
            }
        }
        .navigationTitle("Passkeys")
        .task { await service.refreshList() }
        .confirmationDialog("Remove this passkey?", isPresented: Binding(get: { confirmRemove != nil }, set: { if !$0 { confirmRemove = nil } }),
                            titleVisibility: .visible) {
            Button("Remove", role: .destructive) {
                if let key = confirmRemove {
                    Task {
                        do { try await service.remove(key) } catch { appState.showError(error) }
                    }
                }
            }
        } message: {
            Text("You won't be able to sign in with it any more. Also delete it from Settings › Passwords if you like.")
        }
    }

    static func date(_ iso: String) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let date = formatter.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
        return date?.formatted(date: .abbreviated, time: .omitted) ?? iso
    }
}
