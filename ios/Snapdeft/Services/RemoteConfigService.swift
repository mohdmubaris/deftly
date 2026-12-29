import CryptoKit
import Foundation
import StoreKit

/// `GET /api/v1/config`, cached for an hour; offline the app uses the cached copy or defaults.
@Observable
final class RemoteConfigService {
    static let shared = RemoteConfigService()

    private(set) var config: RemoteConfig
    /// True once a cached or fresh config is available (Home shows a skeleton until then).
    private(set) var hasLoaded = false
    @ObservationIgnored private var fetchedAt: Date?
    private static let dataKey = "remoteConfig.data"
    private static let dateKey = "remoteConfig.fetchedAt"

    private init() {
        if let data = UserDefaults.standard.data(forKey: Self.dataKey),
           let cached = try? JSONDecoder().decode(RemoteConfig.self, from: data) {
            config = cached
            hasLoaded = true
            fetchedAt = UserDefaults.standard.object(forKey: Self.dateKey) as? Date
        } else {
            config = .defaults
        }
    }

    func refreshIfNeeded(force: Bool = false) async {
        if !force, let fetchedAt, Date().timeIntervalSince(fetchedAt) < 3600 { return }
        do {
            let request = try await APIClient.shared.makeRequest("GET", "api/v1/config", auth: false, timeout: 15)
            let data = try await APIClient.shared.send(request)
            let decoded = try JSONDecoder().decode(RemoteConfig.self, from: data)
            config = decoded
            hasLoaded = true
            fetchedAt = Date()
            if let encoded = try? JSONEncoder().encode(decoded) {
                UserDefaults.standard.set(encoded, forKey: Self.dataKey)
            }
            UserDefaults.standard.set(fetchedAt, forKey: Self.dateKey)
        } catch {
            // Keep the cached / default config.
            hasLoaded = true
        }
    }
}

/// StoreKit 2: Plus / Pro subscriptions + a consumable 100-credit pack. On-device tools are always
/// free. The server is the source of truth for plan and credits: after every verified transaction
/// the app sends the signed JWS to `POST /api/v1/billing/apple/verify`, then refreshes `/me`.
///
/// `appAccountToken` comes from `StoreAccount.token(for:)`. The server recomputes it from the uid to tie
/// App Store Server Notifications to the account.
@Observable
final class PurchaseService {
    static let shared = PurchaseService()

    static let subscriptionIDs = ["snapdeft.plus.monthly", "snapdeft.plus.yearly", "snapdeft.pro.monthly", "snapdeft.pro.yearly"]
    static let creditPackID = "snapdeft.credits.100"
    static var productIDs: [String] { subscriptionIDs + [creditPackID] }

    private(set) var products: [Product] = []
    private(set) var activeProductIDs: Set<String> = []
    private(set) var isLoading = false
    private(set) var lastError: String?
    @ObservationIgnored private var updatesTask: Task<Void, Never>?

    private init() {}

    /// Current plan: server plan from `/me` wins; App Store entitlements fill in until it syncs.
    var currentPlanID: String {
        if let plan = AuthService.shared.me?.plan, plan != "free" { return plan }
        if activeProductIDs.contains(where: { $0.hasPrefix("snapdeft.pro") }) { return "pro" }
        if activeProductIDs.contains(where: { $0.hasPrefix("snapdeft.plus") }) { return "plus" }
        return "free"
    }

    func product(id: String?) -> Product? {
        guard let id else { return nil }
        return products.first { $0.id == id }
    }

    func start() {
        guard updatesTask == nil else { return }
        updatesTask = Task {
            for await update in Transaction.updates {
                await PurchaseService.shared.handle(update)
            }
        }
        Task {
            await loadProducts()
            await refreshEntitlements()
        }
    }

    func loadProducts() async {
        guard products.isEmpty, !isLoading else { return }
        isLoading = true
        defer { isLoading = false }
        do {
            products = try await Product.products(for: Self.productIDs).sorted { $0.price < $1.price }
        } catch {
            lastError = error.localizedDescription
        }
    }

    func refreshEntitlements() async {
        var active: Set<String> = []
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result, transaction.revocationDate == nil {
                active.insert(transaction.productID)
            }
        }
        activeProductIDs = active
    }

    /// Returns true when the purchase completed.
    func purchase(_ product: Product) async -> Bool {
        lastError = nil
        guard let uid = AuthService.shared.account?.uid else {
            AppState.shared.showSignIn = true
            return false
        }
        do {
            let result = try await product.purchase(options: [.appAccountToken(StoreAccount.token(for: uid))])
            switch result {
            case .success(let verification):
                guard await handle(verification) else {
                    lastError = String(localized: "The App Store couldn't verify this purchase.")
                    return false
                }
                HapticBus.shared.succeeded()
                return true
            case .pending:
                lastError = String(localized: "Your purchase is waiting for approval.")
                return false
            case .userCancelled:
                return false
            @unknown default:
                return false
            }
        } catch {
            lastError = error.localizedDescription
            HapticBus.shared.failed()
            return false
        }
    }

    /// Sends the signed transaction to the server, then finishes it. Unverified ones are ignored.
    @discardableResult
    private func handle(_ verification: VerificationResult<Transaction>) async -> Bool {
        guard case .verified(let transaction) = verification else { return false }
        do {
            struct Body: Encodable { let signedTransaction: String }
            let body = try JSONEncoder().encode(Body(signedTransaction: verification.jwsRepresentation))
            let request = try await APIClient.shared.makeRequest("POST", "api/v1/billing/apple/verify", auth: true, body: body)
            _ = try await APIClient.shared.send(request)
            await transaction.finish()
        } catch {
            // Not finished: StoreKit re-delivers it via Transaction.updates, so the server catches up later.
            lastError = String(localized: "Purchase received — we'll add it to your account shortly.")
        }
        await refreshEntitlements()
        await AuthService.shared.reload()
        return true
    }

    func restore() async {
        do {
            try await AppStore.sync()
        } catch {
            lastError = error.localizedDescription
        }
        await refreshEntitlements()
        for await result in Transaction.currentEntitlements { await handle(result) }
    }

    func clearCachedAccountState() {
        lastError = nil
    }
}
