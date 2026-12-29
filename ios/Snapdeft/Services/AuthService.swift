import AuthenticationServices
import CryptoKit
@preconcurrency import FirebaseAuth
import FirebaseCore
@preconcurrency import GoogleSignIn
import UIKit

nonisolated struct AccountInfo: Equatable, Sendable {
    var uid: String
    var email: String?
    var displayName: String?
    var isEmailVerified: Bool
    var providers: [String]

    var usesPassword: Bool { providers.contains("password") }
    var usesApple: Bool { providers.contains("apple.com") }
    var usesGoogle: Bool { providers.contains("google.com") }

    /// First name for the greeting.
    var firstName: String? {
        if let name = displayName?.split(separator: "").first, !name.isEmpty { return String(name) }
        if let local = email?.split(separator: "@").first, !local.isEmpty { return String(local).capitalized }
        return nil
    }
}

nonisolated enum AuthFailure: LocalizedError {
    case notConfigured
    case appleTokenMissing
    case googleTokenMissing
    case noPresenter
    case notSignedIn

    var errorDescription: String? {
        switch self {
        case .notConfigured: String(localized: "Sign-in isn't available right now. On-device tools still work.")
        case .appleTokenMissing: String(localized: "Apple didn't return a sign-in token. Please try again.")
        case .googleTokenMissing: String(localized: "Google didn't return a sign-in token. Please try again.")
        case .noPresenter: String(localized: "Couldn't show the sign-in screen.")
        case .notSignedIn: String(localized: "You're not signed in.")
        }
    }
}

/// Firebase Auth wrapper: Sign in with Apple, Google and email/password. Everything is optional —
/// without `GoogleService-Info.plist` the app runs signed-out and AI features explain why.
@Observable
final class AuthService {
    static let shared = AuthService()

    private(set) var isConfigured = false
    private(set) var account: AccountInfo?
    private(set) var me: MeResponse?
    @ObservationIgnored private var listener: (any NSObjectProtocol)?
    @ObservationIgnored private var currentNonce: String?

    var isSignedIn: Bool { account != nil }

    private init() {}

    /// Configures Firebase only when GoogleService-Info.plist is bundled.
    func configureIfPossible() {
        guard !isConfigured else { return }
        guard Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil else { return }
        if FirebaseApp.app() == nil { FirebaseApp.configure() }
        isConfigured = true
        if let clientID = FirebaseApp.app()?.options.clientID {
            GIDSignIn.sharedInstance.configuration = GIDConfiguration(clientID: clientID)
        }
        listener = Auth.auth().addStateDidChangeListener { _, _ in
            Task { @MainActor in AuthService.shared.refresh() }
        }
        refresh()
    }

    func refresh() {
        guard isConfigured, let user = Auth.auth().currentUser else {
            account = nil
            me = nil
            ThemeStore.shared.setColorThemesUnlocked(false)
            return
        }
        account = AccountInfo(uid: user.uid,
                              email: user.email,
                              displayName: user.displayName,
                              isEmailVerified: user.isEmailVerified,
                              providers: user.providerData.map { $0.providerID })
        ThemeStore.shared.setColorThemesUnlocked(true)
    }

    func idToken() async throws -> String? {
        guard isConfigured, let user = Auth.auth().currentUser else { return nil }
        return try await user.getIDToken()
    }

    /// Reloads the user (e.g. after verifying email) and fetches `/me` (AI credits).
    func reload() async {
        guard isConfigured, let user = Auth.auth().currentUser else { return }
        try? await user.reload()
        refresh()
        me = try? await APIClient.shared.get(MeResponse.self, "api/v1/me", auth: true)
    }

    // MARK: Apple

    func prepareAppleRequest(_ request: ASAuthorizationAppleIDRequest) {
        let nonce = Nonce.random()
        currentNonce = nonce
        request.requestedScopes = [.fullName, .email]
        request.nonce = Nonce.sha256(nonce)
    }

    /// Returns false when the person cancelled.
    @discardableResult
    func handleApple(_ result: Result<ASAuthorization, Error>) async throws -> Bool {
        switch result {
        case .failure(let error):
            if let authError = error as? ASAuthorizationError, authError.code == .canceled { return false }
            throw error
        case .success(let authorization):
            guard isConfigured else { throw AuthFailure.notConfigured }
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = credential.identityToken,
                  let idToken = String(data: tokenData, encoding: .utf8),
                  let nonce = currentNonce else { throw AuthFailure.appleTokenMissing }
            let firebaseCredential = OAuthProvider.appleCredential(withIDToken: idToken, rawNonce: nonce,
                                                                   fullName: credential.fullName)
            try await signIn(with: firebaseCredential)
            return true
        }
    }

    /// For account deletion: the fresh authorization code from a re-auth with Apple.
    func appleAuthorizationCode(from result: Result<ASAuthorization, Error>) -> String? {
        guard case .success(let authorization) = result,
              let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = credential.authorizationCode else { return nil }
        return String(data: data, encoding: .utf8)
    }

    // MARK: Google

    func signInWithGoogle() async throws {
        guard isConfigured else { throw AuthFailure.notConfigured }
        guard let presenter = UIApplication.shared.snapdeftTopViewController else { throw AuthFailure.noPresenter }
        do {
            let result = try await GIDSignIn.sharedInstance.signIn(withPresenting: presenter)
            guard let idToken = result.user.idToken?.tokenString else { throw AuthFailure.googleTokenMissing }
            let credential = GoogleAuthProvider.credential(withIDToken: idToken,
                                                           accessToken: result.user.accessToken.tokenString)
            try await signIn(with: credential)
        } catch {
            let ns = error as NSError
            if ns.domain == "com.google.GIDSignIn" && ns.code == -5 { return } // cancelled
            throw error
        }
    }

    func handle(url: URL) -> Bool {
        GIDSignIn.sharedInstance.handle(url)
    }

    // MARK: Email

    func signUp(email: String, password: String) async throws {
        guard isConfigured else { throw AuthFailure.notConfigured }
        _ = try await Auth.auth().createUser(withEmail: email, password: password)
        try? await Auth.auth().currentUser?.sendEmailVerification()
        await didSignIn()
    }

    func signIn(email: String, password: String) async throws {
        guard isConfigured else { throw AuthFailure.notConfigured }
        _ = try await Auth.auth().signIn(withEmail: email, password: password)
        await didSignIn()
    }

    /// Passkey sign-in: the server verifies the WebAuthn assertion and returns a Firebase custom token.
    func signIn(customToken: String) async throws {
        guard isConfigured else { throw AuthFailure.notConfigured }
        _ = try await Auth.auth().signIn(withCustomToken: customToken)
        await didSignIn()
    }

    func sendPasswordReset(email: String) async throws {
        guard isConfigured else { throw AuthFailure.notConfigured }
        try await Auth.auth().sendPasswordReset(withEmail: email)
    }

    func resendVerification() async throws {
        guard isConfigured, let user = Auth.auth().currentUser else { throw AuthFailure.notSignedIn }
        try await user.sendEmailVerification()
    }

    func changePassword(current: String, new: String) async throws {
        guard isConfigured, let user = Auth.auth().currentUser, let email = user.email else { throw AuthFailure.notSignedIn }
        let credential = EmailAuthProvider.credential(withEmail: email, password: current)
        _ = try await user.reauthenticate(with: credential)
        try await user.updatePassword(to: new)
    }

    // MARK: Sign out / delete

    func signOut() async {
        await PushService.shared.unregister()
        if isConfigured { try? Auth.auth().signOut() }
        GIDSignIn.sharedInstance.signOut()
        clearAccountLocalData()
        refresh()
        await BoardReminders.sync(mayAsk: false)
    }

    /// `DELETE /api/v1/me`, then local sign-out and wipe of account-linked local state.
    /// Files on the device are kept.
    func deleteAccount(appleAuthorizationCode: String?) async throws {
        guard isConfigured, Auth.auth().currentUser != nil else { throw AuthFailure.notSignedIn }
        if let code = appleAuthorizationCode {
            try? await Auth.auth().revokeToken(withAuthorizationCode: code)
        }
        _ = try await APIClient.shared.delete(OKResponse.self, "api/v1/me")
        try? Auth.auth().signOut()
        GIDSignIn.sharedInstance.signOut()
        clearAccountLocalData()
        refresh()
        await BoardReminders.sync(mayAsk: false)
    }

    private func signIn(with credential: AuthCredential) async throws {
        _ = try await Auth.auth().signIn(with: credential)
        await didSignIn()
    }

    private func didSignIn() async {
        refresh()
        HapticBus.shared.succeeded()
        await PushService.shared.registerIfPossible()
        await reload()
        await PurchaseService.shared.refreshEntitlements()
    }

    private func clearAccountLocalData() {
        me = nil
        PushService.shared.forgetRegistration()
        PurchaseService.shared.clearCachedAccountState()
    }
}

nonisolated enum Nonce {
    static func random(length: Int = 32) -> String {
        let charset = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._")
        var generator = SystemRandomNumberGenerator()
        var result = ""
        for _ in 0..<length {
            result.append(charset[Int.random(in: 0..<charset.count, using: &generator)])
        }
        return result
    }

    static func sha256(_ input: String) -> String {
        SHA256.hash(data: Data(input.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}

extension UIApplication {
    /// Top-most view controller of the active scene (for SDKs that need a presenter).
    var snapdeftTopViewController: UIViewController? {
        let scenes = connectedScenes.compactMap { $0 as? UIWindowScene }
        let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
        var top = scene?.keyWindow?.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }
}
