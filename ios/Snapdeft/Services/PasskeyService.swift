import AuthenticationServices
import Foundation
import UIKit

/// Passkeys (WebAuthn) via AuthenticationServices.
/// - Sign in: `POST /api/v1/passkeys/login/options` → assertion → `POST …/login/verify` → custom token.
/// - Add: `POST /api/v1/passkeys/register/options` (Bearer) → registration → `POST …/register/verify`.
/// The relying party is the website's domain; the app needs the Associated Domains entitlement
/// `webcredentials:<domain>` and the site serves `/.well-known/apple-app-site-association`.
@Observable
final class PasskeyService {
    static let shared = PasskeyService()

    nonisolated enum Failure: LocalizedError {
        case cancelled, badOptions, unsupported
        var errorDescription: String? {
            switch self {
            case .cancelled: String(localized: "Passkey sign-in was cancelled.")
            case .badOptions: String(localized: "The server sent passkey options Snapdeft couldn't read.")
            case .unsupported: String(localized: "Passkeys need iOS with iCloud Keychain turned on.")
            }
        }
    }

    private(set) var passkeys: [PasskeyInfo] = []
    @ObservationIgnored private var coordinator: PasskeyCoordinator?

    private init() {}

    /// Fallback relying party: `SnapdeftPasskeyDomain` in Info.plist, else the API host.
    static var defaultRelyingParty: String {
        if let value = Bundle.main.object(forInfoDictionaryKey: "SnapdeftPasskeyDomain") as? String,
           !value.isEmpty, !value.contains("$(") { return value }
        return APIClient.shared.webURL("").host() ?? "snapdeft.web.app"
    }

    // MARK: Sign in

    func signIn() async throws {
        let request = try await APIClient.shared.makeRequest("POST", "api/v1/passkeys/login/options", auth: false, body: Data("{}".utf8))
        let options = try APIClient.decode(PasskeyLoginOptions.self, from: try await APIClient.shared.send(request))
        guard let challenge = Base64URL.decode(options.options.challenge) else { throw Failure.badOptions }
        let rp = options.options.rpId ?? Self.defaultRelyingParty
        let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: rp)
        let assertionRequest = provider.createCredentialAssertionRequest(challenge: challenge)
        assertionRequest.userVerificationPreference = .required
        let authorization = try await perform(assertionRequest)
        guard let credential = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion else {
            throw Failure.badOptions
        }
        let id = Base64URL.encode(credential.credentialID)
        var response: [String: String] = [
            "clientDataJSON": Base64URL.encode(credential.rawClientDataJSON),
            "authenticatorData": Base64URL.encode(credential.rawAuthenticatorData),
            "signature": Base64URL.encode(credential.signature),
        ]
        if let handle = credential.userID, !handle.isEmpty { response["userHandle"] = Base64URL.encode(handle) }
        let body: [String: Any] = [
            "challengeId": options.challengeId,
            "response": ["id": id, "rawId": id, "type": "public-key", "response": response,
                         "clientExtensionResults": [String: String](), "authenticatorAttachment": "platform"],
        ]
        let verify = try await APIClient.shared.makeRequest("POST", "api/v1/passkeys/login/verify", auth: false,
                                                            body: try JSONSerialization.data(withJSONObject: body))
        let token = try APIClient.decode(CustomTokenResponse.self, from: try await APIClient.shared.send(verify))
        try await AuthService.shared.signIn(customToken: token.customToken)
    }

    // MARK: Manage

    func refreshList() async {
        guard AuthService.shared.isSignedIn else { passkeys = []; return }
        if let list = try? await APIClient.shared.get(PasskeyList.self, "api/v1/passkeys", auth: true) {
            passkeys = list.passkeys
        }
    }

    func add(name: String) async throws {
        let request = try await APIClient.shared.makeRequest("POST", "api/v1/passkeys/register/options", auth: true, body: Data("{}".utf8))
        let options = try APIClient.decode(PasskeyRegistrationOptions.self, from: try await APIClient.shared.send(request))
        guard let challenge = Base64URL.decode(options.challenge), let userID = Base64URL.decode(options.user.id) else {
            throw Failure.badOptions
        }
        let provider = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: options.rp.id ?? Self.defaultRelyingParty)
        let registration = provider.createCredentialRegistrationRequest(challenge: challenge, name: options.user.name, userID: userID)
        registration.userVerificationPreference = .required
        let authorization = try await perform(registration)
        guard let credential = authorization.credential as? ASAuthorizationPlatformPublicKeyCredentialRegistration,
              let attestation = credential.rawAttestationObject else { throw Failure.badOptions }
        let id = Base64URL.encode(credential.credentialID)
        let body: [String: Any] = [
            "name": name,
            "response": [
                "id": id, "rawId": id, "type": "public-key", "authenticatorAttachment": "platform",
                "clientExtensionResults": [String: String](),
                "response": [
                    "clientDataJSON": Base64URL.encode(credential.rawClientDataJSON),
                    "attestationObject": Base64URL.encode(attestation),
                    "transports": ["internal", "hybrid"],
                ],
            ],
        ]
        let verify = try await APIClient.shared.makeRequest("POST", "api/v1/passkeys/register/verify", auth: true,
                                                            body: try JSONSerialization.data(withJSONObject: body))
        _ = try await APIClient.shared.send(verify)
        await refreshList()
    }

    func remove(_ passkey: PasskeyInfo) async throws {
        let request = try await APIClient.shared.makeRequest("DELETE", "api/v1/passkeys",
                                                             query: [URLQueryItem(name: "id", value: passkey.id)], auth: true)
        _ = try await APIClient.shared.send(request)
        passkeys.removeAll { $0.id == passkey.id }
    }

    private func perform(_ request: ASAuthorizationRequest) async throws -> ASAuthorization {
        try await withCheckedThrowingContinuation { continuation in
            let coordinator = PasskeyCoordinator { result in
                continuation.resume(with: result)
                PasskeyService.shared.coordinator = nil
            }
            self.coordinator = coordinator
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = coordinator
            controller.presentationContextProvider = coordinator
            controller.performRequests()
        }
    }
}

final class PasskeyCoordinator: NSObject {
    let completion: (Result<ASAuthorization, Error>) -> Void
    init(completion: @escaping (Result<ASAuthorization, Error>) -> Void) { self.completion = completion }
}

extension PasskeyCoordinator: @preconcurrency ASAuthorizationControllerDelegate, @preconcurrency ASAuthorizationControllerPresentationContextProviding {
    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        completion(.success(authorization))
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        if let error = error as? ASAuthorizationError, error.code == .canceled {
            completion(.failure(PasskeyService.Failure.cancelled))
        } else {
            completion(.failure(error))
        }
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            .flatMap(\.windows).first { $0.isKeyWindow } ?? ASPresentationAnchor()
    }
}
