package app.deftly.core.billing

import android.app.Activity
import android.content.Context
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import app.deftly.core.network.Plan
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/** A store offer for one subscription product, with its localized price. */
data class StoreOffer(val productId: String, val formattedPrice: String, val offerToken: String, val details: ProductDetails)

sealed interface BillingStatus {
    data object Idle : BillingStatus
    data object Unavailable : BillingStatus
    data object Ready : BillingStatus
    data object Purchased : BillingStatus
    data class Failed(val code: Int) : BillingStatus
}

/**
 * Google Play Billing for the Plus / Pro subscriptions (DESIGN.md product ids). Prices come from
 * the store; entitlement (AI credits) is granted by the server, reported back in `GET /me` → `plan` / `credits`.
 *
 * STUB: there's no purchase-verification endpoint in API.md yet, so purchases are acknowledged
 * on-device; move acknowledgement + verification server-side when the endpoint exists.
 */
class BillingManager(context: Context, private val scope: CoroutineScope) {
    private val _offers = MutableStateFlow<Map<String, StoreOffer>>(emptyMap())
    val offers: StateFlow<Map<String, StoreOffer>> = _offers.asStateFlow()

    private val _status = MutableStateFlow<BillingStatus>(BillingStatus.Idle)
    val status: StateFlow<BillingStatus> = _status.asStateFlow()

    private val _activeProducts = MutableStateFlow<Set<String>>(emptySet())
    val activeProducts: StateFlow<Set<String>> = _activeProducts.asStateFlow()

    private val listener = PurchasesUpdatedListener { result, purchases ->
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> purchases.orEmpty().forEach { handle(it) }
            BillingClient.BillingResponseCode.USER_CANCELED -> _status.value = BillingStatus.Ready
            else -> _status.value = BillingStatus.Failed(result.responseCode)
        }
    }

    private val client: BillingClient = BillingClient.newBuilder(context.applicationContext)
        .setListener(listener)
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .enableAutoServiceReconnection()
        .build()

    private suspend fun connect(): Boolean {
        if (client.isReady) return true
        return suspendCancellableCoroutine { cont ->
            client.startConnection(object : BillingClientStateListener {
                override fun onBillingSetupFinished(result: BillingResult) {
                    if (cont.isActive) cont.resume(result.responseCode == BillingClient.BillingResponseCode.OK)
                }

                override fun onBillingServiceDisconnected() {
                    if (cont.isActive) cont.resume(false)
                }
            })
        }
    }

    /** Loads localized prices and existing purchases. Safe to call repeatedly. */
    fun load(productIds: List<String> = Plan.ProductIds) {
        scope.launch {
            if (!connect()) {
                _status.value = BillingStatus.Unavailable
                return@launch
            }
            val params = QueryProductDetailsParams.newBuilder().setProductList(
                productIds.map {
                    QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.SUBS).build()
                },
            ).build()
            val details = suspendCancellableCoroutine { cont ->
                client.queryProductDetailsAsync(params) { _, result -> if (cont.isActive) cont.resume(result.productDetailsList) }
            }
            _offers.value = details.mapNotNull { d ->
                val offer = d.subscriptionOfferDetails?.firstOrNull() ?: return@mapNotNull null
                val price = offer.pricingPhases.pricingPhaseList.lastOrNull()?.formattedPrice ?: return@mapNotNull null
                d.productId to StoreOffer(d.productId, price, offer.offerToken, d)
            }.toMap()
            _status.value = BillingStatus.Ready
            refreshPurchases()
        }
    }

    private suspend fun refreshPurchases() {
        val purchases = suspendCancellableCoroutine { cont ->
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()) { _, list ->
                if (cont.isActive) cont.resume(list)
            }
        }
        purchases.forEach { handle(it, quiet = true) }
        _activeProducts.value = purchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }.flatMap { it.products }.toSet()
    }

    /** Opens Google Play's purchase sheet. [accountId] is an obfuscated id (the Firebase uid hash). */
    fun purchase(activity: Activity, productId: String, accountId: String?): Boolean {
        val offer = _offers.value[productId] ?: return false
        val product = BillingFlowParams.ProductDetailsParams.newBuilder()
            .setProductDetails(offer.details)
            .setOfferToken(offer.offerToken)
            .build()
        val params = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(listOf(product))
            .apply { if (accountId != null) setObfuscatedAccountId(accountId) }
            .build()
        return client.launchBillingFlow(activity, params).responseCode == BillingClient.BillingResponseCode.OK
    }

    fun restore() = scope.launch { if (connect()) refreshPurchases() else _status.value = BillingStatus.Unavailable }

    private fun handle(purchase: Purchase, quiet: Boolean = false) {
        if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED) return
        _activeProducts.value = _activeProducts.value + purchase.products
        if (!quiet) _status.value = BillingStatus.Purchased
        if (!purchase.isAcknowledged) {
            client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.purchaseToken).build()) { }
        }
    }

    fun consumeStatus() {
        if (_status.value is BillingStatus.Purchased || _status.value is BillingStatus.Failed) _status.value = BillingStatus.Ready
    }
}
