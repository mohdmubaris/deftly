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
                    DeftlyLogoTile(accent: theme.accentColor, deep: theme.deepColor, size: 72)
                        .padding(.top, 12)
                    Text("Sign in to Deftly ✨").font(.title2.weight(.bold))
                    Text("Unlock AI features and colour themes. Your files stay on your iPhone either way 🔒")
                        .font(.subheadline).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)

                    if !auth.isConfigured {
                        Callout(symbol: "exclamationmark.triangle.fill",
                                text: "Sign-in isn't configured yet. All on-device tools keep working.",
                                tint: Palette.warning)
                    }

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
                            Text("G").font(.headline.weight(.black)).foregroundStyle(.blue)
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
                                appState.showToast(String(localized: "🎉 Account created — check your inbox to verify your email"))
                            }
                            finish()
                        }
                    }
                    .buttonStyle(.deftlyPrimary)
                    .disabled(!auth.isConfigured || working || !email.contains("@") || password.count < 6)

                    if mode == .signIn {
                        Button("Forgot password?") {
                            run {
                                try await auth.sendPasswordReset(email: email)
                                message = String(localized: "📬 Check your inbox for a reset link.")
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
                message = "😅 " + error.localizedDescription
                HapticBus.shared.failed()
            }
            working = false
        }
    }

    private func finish() {
        appState.showToast(String(localized: "🎉 You're signed in"))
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
                                appState.showToast(String(localized: "🎉 Password changed"))
                                dismiss()
                            } catch {
                                self.error = "😅 " + error.localizedDescription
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
                    Text("This permanently deletes your Deftly account, AI credits and registered devices. Files on your iPhone and in iCloud Drive stay where they are. This can't be undone.")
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
                        Text("Confirm with Apple so Deftly can also revoke its Sign in with Apple access.")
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
                                self.error = "😅 " + error.localizedDescription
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
    @State private var yearly = true
    @State private var buying: String?

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                FluentEmoji(asset: Emoji.sparkles.0, fallback: Emoji.sparkles.1, size: 84)
                    .floating(amplitude: 4, period: 4)
                Text("More AI credits ✨").font(.title.weight(.bold))
                Text("Every tool is free and unlimited on your iPhone. Plans add AI credits for chat with PDF, AI OCR, form auto-fill, transcription with speaker names, summaries and AI backgrounds.")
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

                ForEach(remote.config.plans) { plan in
                    planCard(plan)
                }

                Text("1 AI credit = one AI action (a PDF chat message, an OCR page, a form auto-fill, a summary, a background removal or an AI background). Transcription uses 1 credit per started 10 minutes.")
                    .font(.caption).foregroundStyle(Palette.ink2).multilineTextAlignment(.center)

                if let error = purchases.lastError {
                    Text("😅 \(error)").font(.footnote).foregroundStyle(Palette.danger)
                }

                HStack(spacing: 20) {
                    Button("Restore purchases") { Task { await purchases.restore() } }
                    Link("Terms", destination: APIClient.shared.webURL("terms"))
                    Link("Privacy", destination: APIClient.shared.webURL("privacy"))
                }
                .font(.footnote)
                Text("Subscriptions renew automatically until cancelled in Settings › Apple Account › Subscriptions.")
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
        .task { await purchases.loadProducts() }
    }

    private func planCard(_ plan: RemoteConfig.Plan) -> some View {
        let productID = yearly ? (plan.productIdYearly ?? plan.productIdMonthly) : plan.productIdMonthly
        let product = purchases.product(id: productID)
        let isCurrent = purchases.currentPlanID == plan.id
        let price = product?.displayPrice ?? (yearly ? (plan.priceYearly ?? plan.priceMonthly) : plan.priceMonthly) ?? ""
        let creditsText = plan.creditsPeriod == "day"
            ? String(localized: "\(plan.credits) AI credits a day")
            : String(localized: "\(plan.credits) AI credits a month")
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text(plan.name).font(.title3.weight(.bold))
                if plan.id == "pro" { AIBadge(compact: true) }
                Spacer()
                Text(price).font(.headline)
                if productID != nil { Text(yearly ? "/yr" : "/mo").font(.caption).foregroundStyle(Palette.ink2) }
            }
            Label(creditsText, systemImage: "sparkle").font(.subheadline.weight(.semibold))
            ForEach(plan.extras, id: \.self) { extra in
                Label(extra, systemImage: "checkmark").font(.subheadline).foregroundStyle(Palette.ink2)
            }
            if isCurrent {
                Text("Your plan 🎉").font(.subheadline.weight(.bold)).foregroundStyle(Palette.success)
            } else if let product {
                Button {
                    guard auth.isSignedIn else { appState.showSignIn = true; return }
                    buying = product.id
                    Task {
                        if await purchases.purchase(product) {
                            appState.showToast(String(localized: "🎉 Welcome to \(plan.name)!"))
                        }
                        buying = nil
                    }
                } label: {
                    HStack {
                        Text("Choose \(plan.name)")
                        if buying == product.id { ProgressView().tint(.white) }
                    }
                }
                .buttonStyle(.deftlyPrimary)
                .disabled(buying != nil)
            } else if productID != nil {
                Text("Not available in the App Store yet.").font(.footnote).foregroundStyle(Palette.ink2)
            }
        }
        .padding(18)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 28, style: .continuous)
                .stroke(isCurrent || plan.id == "plus" ? AnyShapeStyle(theme.gradient) : AnyShapeStyle(Palette.line),
                        lineWidth: isCurrent || plan.id == "plus" ? 2 : 0.5)
        }
    }
}
