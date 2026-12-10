import Foundation
import StoreKit

/// `GET /api/v1/config`, cached for an hour; offline the app uses the cached copy or defaults.
@Observable
final class RemoteConfigService {
    static let shared = RemoteConfigService()

    private(set) var config: RemoteConfig
    @ObservationIgnored private var fetchedAt: Date?
    private static let dataKey = "remoteConfig.data"
    private static let dateKey = "remoteConfig.fetchedAt"

    private init() {
        if let data = UserDefaults.standard.data(forKey: Self.dataKey),
           let cached = try? JSONDecoder().decode(RemoteConfig.self, from: data) {
            config = cached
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
            fetchedAt = Date()
            if let encoded = try? JSONEncoder().encode(decoded) {
                UserDefaults.standard.set(encoded, forKey: Self.dataKey)
            }
            UserDefaults.standard.set(fetchedAt, forKey: Self.dateKey)
        } catch {
            // Keep the cached / default config.
        }
    }
}

/// StoreKit 2 subscriptions for AI credits (Plus / Pro). On-device tools are always free.
/// The server is the source of truth for credits; after a purchase the app refreshes `/me`.
@Observable
final class PurchaseService {
    static let shared = PurchaseService()

    static let productIDs = ["deftly.plus.monthly", "deftly.plus.yearly", "deftly.pro.monthly", "deftly.pro.yearly"]

    private(set) var products: [Product] = []
    private(set) var activeProductIDs: Set<String> = []
    private(set) var isLoading = false
    private(set) var lastError: String?
    @ObservationIgnored private var updatesTask: Task<Void, Never>?

    private init() {}

    /// Current plan id derived from App Store entitlements ("free" when none).
    var currentPlanID: String {
        if activeProductIDs.contains(where: { $0.hasPrefix("deftly.pro") }) { return "pro" }
        if activeProductIDs.contains(where: { $0.hasPrefix("deftly.plus") }) { return "plus" }
        return AuthService.shared.me?.plan ?? "free"
    }

    func product(id: String?) -> Product? {
        guard let id else { return nil }
        return products.first { $0.id == id }
    }

    func start() {
        guard updatesTask == nil else { return }
        updatesTask = Task {
            for await update in Transaction.updates {
                if case .verified(let transaction) = update {
                    await transaction.finish()
                    await PurchaseService.shared.refreshEntitlements()
                }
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
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                guard case .verified(let transaction) = verification else {
                    lastError = String(localized: "The App Store couldn't verify this purchase.")
                    return false
                }
                await transaction.finish()
                await refreshEntitlements()
                await AuthService.shared.reload()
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

    func restore() async {
        do {
            try await AppStore.sync()
        } catch {
            lastError = error.localizedDescription
        }
        await refreshEntitlements()
    }

    func clearCachedAccountState() {
        lastError = nil
    }
}
