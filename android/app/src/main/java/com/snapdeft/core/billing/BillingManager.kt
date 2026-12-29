package com.snapdeft.core.billing

import android.app.Activity
import android.content.Context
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
import com.snapdeft.core.network.Plan
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/** A store offer with its localized price. [offerToken] is null for one-time products. */
data class StoreOffer(val productId: String, val formattedPrice: String, val offerToken: String?, val details: ProductDetails)

sealed interface BillingStatus {
    data object Idle : BillingStatus
    data object Unavailable : BillingStatus
    data object Ready : BillingStatus
    data object Purchased : BillingStatus
    /** Paid, but the server could not confirm it yet. Tried again on the next launch. */
    data object Unconfirmed : BillingStatus
    data class Failed(val code: Int) : BillingStatus
}

/**
 * Google Play Billing for the Plus / Pro subscriptions (DESIGN.md product ids). Prices come from
 * the store; entitlement (AI credits) is granted by the server, reported back in `GET /me` → `plan` / `credits`.
 *
 * [verify] sends each purchase to `POST /billing/google/verify`. The server checks it with Google, adds the
 * plan or credits, and acknowledges or consumes it. Google refunds a purchase nobody acknowledges.
 */
class BillingManager(
    context: Context,
    private val scope: CoroutineScope,
    private val verify: suspend (productId: String, purchaseToken: String) -> Unit,
) {
    private val _offers = MutableStateFlow<Map<String, StoreOffer>>(emptyMap())
    val offers: StateFlow<Map<String, StoreOffer>> = _offers.asStateFlow()

    private val _status = MutableStateFlow<BillingStatus>(BillingStatus.Idle)
    val status: StateFlow<BillingStatus> = _status.asStateFlow()

    private val _activeProducts = MutableStateFlow<Set<String>>(emptySet())
    val activeProducts: StateFlow<Set<String>> = _activeProducts.asStateFlow()

    private val listener = PurchasesUpdatedListener { result, purchases ->
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> scope.launch { purchases.orEmpty().forEach { handle(it) } }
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
            val subs = query(productIds, BillingClient.ProductType.SUBS).mapNotNull { d ->
                val offer = d.subscriptionOfferDetails?.firstOrNull() ?: return@mapNotNull null
                val price = offer.pricingPhases.pricingPhaseList.lastOrNull()?.formattedPrice ?: return@mapNotNull null
                StoreOffer(d.productId, price, offer.offerToken, d)
            }
            val packs = query(listOf(Plan.CREDIT_PACK), BillingClient.ProductType.INAPP).mapNotNull { d ->
                d.oneTimePurchaseOfferDetails?.let { StoreOffer(d.productId, it.formattedPrice, null, d) }
            }
            _offers.value = (subs + packs).associateBy { it.productId }
            _status.value = BillingStatus.Ready
            refreshPurchases()
        }
    }

    private suspend fun query(ids: List<String>, type: String): List<ProductDetails> {
        val params = QueryProductDetailsParams.newBuilder().setProductList(
            ids.map { QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(type).build() },
        ).build()
        return suspendCancellableCoroutine { cont ->
            client.queryProductDetailsAsync(params) { _, result -> if (cont.isActive) cont.resume(result.productDetailsList) }
        }
    }

    private suspend fun owned(type: String): List<Purchase> = suspendCancellableCoroutine { cont ->
        client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(type).build()) { _, list ->
            if (cont.isActive) cont.resume(list)
        }
    }

    private suspend fun refreshPurchases() {
        val subs = owned(BillingClient.ProductType.SUBS)
        (subs + owned(BillingClient.ProductType.INAPP)).forEach { handle(it, quiet = true) }
        _activeProducts.value = subs.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }.flatMap { it.products }.toSet()
    }

    /** Opens Google Play's purchase sheet. [accountId] comes from [playAccountId]. */
    fun purchase(activity: Activity, productId: String, accountId: String): Boolean {
        val offer = _offers.value[productId] ?: return false
        val product = BillingFlowParams.ProductDetailsParams.newBuilder()
            .setProductDetails(offer.details)
            .apply { offer.offerToken?.let { setOfferToken(it) } }
            .build()
        val params = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(listOf(product))
            .setObfuscatedAccountId(accountId)
            .build()
        return client.launchBillingFlow(activity, params).responseCode == BillingClient.BillingResponseCode.OK
    }

    fun restore() = scope.launch { if (connect()) refreshPurchases() else _status.value = BillingStatus.Unavailable }

    /** After launch: finishes purchases that were paid while the app was closed or offline. */
    fun syncPending() = scope.launch { if (connect()) refreshPurchases() }

    private suspend fun handle(purchase: Purchase, quiet: Boolean = false) {
        if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED) return
        val productId = purchase.products.firstOrNull() ?: return
        val confirmed = runCatching { verify(productId, purchase.purchaseToken) }.isSuccess
        if (productId != Plan.CREDIT_PACK) _activeProducts.value = _activeProducts.value + productId
        if (!quiet) _status.value = if (confirmed) BillingStatus.Purchased else BillingStatus.Unconfirmed
    }

    fun consumeStatus() {
        if (_status.value is BillingStatus.Purchased || _status.value is BillingStatus.Unconfirmed || _status.value is BillingStatus.Failed) _status.value = BillingStatus.Ready
    }
}
