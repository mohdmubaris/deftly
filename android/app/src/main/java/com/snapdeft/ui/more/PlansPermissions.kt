package com.snapdeft.ui.more

import android.Manifest
import android.os.Build
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.snapdeft.AppGraph
import com.snapdeft.R
import com.snapdeft.core.auth.AuthState
import com.snapdeft.core.billing.BillingStatus
import com.snapdeft.core.billing.playAccountId
import com.snapdeft.core.designsystem.AiBadge
import com.snapdeft.core.designsystem.BannerTone
import com.snapdeft.core.designsystem.CardShape
import com.snapdeft.core.designsystem.Snapdeft
import com.snapdeft.core.designsystem.IconTile
import com.snapdeft.core.designsystem.GradientButton
import com.snapdeft.core.designsystem.InfoBanner
import com.snapdeft.core.designsystem.LocalSnackbarHostState
import com.snapdeft.core.designsystem.OutlineButton
import com.snapdeft.core.designsystem.ToolScaffold
import com.snapdeft.core.network.Plan
import com.snapdeft.core.nav.LocalAppNavigator
import com.snapdeft.core.ui.findActivity
import com.snapdeft.core.ui.hasPermission
import com.snapdeft.core.ui.openAppSettings
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll

// ---------------------------------------------------------------- Permissions (DESIGN.md)

private data class PermissionInfo(val icon: ImageVector, val title: Int, val reason: Int, val granted: Boolean?)

/** More → Permissions: live status, a one-line reason and "Open Settings" for each. */
@Composable
fun PermissionsScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    var refresh by remember { mutableIntStateOf(0) }
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) refresh++ }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs) }
    }
    val items = remember(refresh) {
        listOf(
            PermissionInfo(Icons.Rounded.CameraAlt, R.string.perm_camera, R.string.perm_camera_reason, context.hasPermission(Manifest.permission.CAMERA)),
            PermissionInfo(Icons.Rounded.Mic, R.string.perm_mic, R.string.perm_mic_reason, context.hasPermission(Manifest.permission.RECORD_AUDIO)),
            // Snapdeft uses the system photo picker, which needs no permission.
            PermissionInfo(Icons.Rounded.PhotoLibrary, R.string.perm_photos, R.string.perm_photos_reason, null),
            PermissionInfo(Icons.Rounded.Notifications, R.string.perm_notifications, R.string.perm_notifications_reason, notificationsGranted(context)),
        )
    }
    ToolScaffold(title = stringResource(R.string.permissions_title), onBack = onBack) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconTile(Icons.Rounded.Lock, size = 44.dp)
                Text(stringResource(R.string.perm_intro), style = MaterialTheme.typography.bodyMedium, color = Snapdeft.colors.ink2, modifier = Modifier.weight(1f))
            }
            items.forEach { item ->
                SettingsGroup(null) {
                    Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                        Icon(item.icon, null, tint = Snapdeft.colors.accent, modifier = Modifier.size(26.dp))
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(item.title), style = MaterialTheme.typography.titleSmall)
                            Text(stringResource(item.reason), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                            val (label, color) = when (item.granted) {
                                true -> stringResource(R.string.perm_granted) to Snapdeft.colors.success
                                false -> stringResource(R.string.perm_denied) to Snapdeft.colors.warning
                                null -> stringResource(R.string.perm_not_needed) to Snapdeft.colors.ink2
                            }
                            Text(label, style = MaterialTheme.typography.labelMedium, color = color, modifier = Modifier.padding(top = 4.dp))
                        }
                    }
                    if (item.granted != null) {
                        TextButton(
                            onClick = { if (item.title == R.string.perm_notifications && Build.VERSION.SDK_INT >= 26) openNotificationSettings(context) else context.openAppSettings() },
                            modifier = Modifier.align(Alignment.End).padding(end = 8.dp, bottom = 4.dp),
                        ) { Text(stringResource(R.string.action_open_settings)) }
                    }
                }
            }
            Text(stringResource(R.string.perm_ask_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2, modifier = Modifier.padding(bottom = 24.dp))
        }
    }
}

// ---------------------------------------------------------------- Plans & paywall

/** Plans + paywall (Google Play Billing). On-device tools are always free; plans add AI credits. */
@Composable
fun PlansScreen(onBack: () -> Unit) {
    val context = LocalContext.current
    val nav = LocalAppNavigator.current
    val snackbar = LocalSnackbarHostState.current
    val config by AppGraph.config.config.collectAsState()
    val auth by AppGraph.auth.state.collectAsState()
    val me by AppGraph.account.me.collectAsState()
    val offers by AppGraph.billing.offers.collectAsState()
    val status by AppGraph.billing.status.collectAsState()
    val active by AppGraph.billing.activeProducts.collectAsState()
    var yearly by remember { mutableStateOf(true) }
    val user = (auth as? AuthState.SignedIn)?.user
    val thanks = stringResource(R.string.plan_thanks)
    val failed = stringResource(R.string.plan_store_unavailable)
    val unconfirmed = stringResource(R.string.plan_unconfirmed)

    LaunchedEffect(Unit) {
        AppGraph.billing.load(config.effectivePlans.flatMap { it.productIds.values }.ifEmpty { Plan.ProductIds })
        AppGraph.account.refreshMe()
    }
    LaunchedEffect(status) {
        when (status) {
            BillingStatus.Purchased -> { snackbar.showSnackbar(thanks); AppGraph.account.refreshMe(); AppGraph.billing.consumeStatus() }
            BillingStatus.Unconfirmed -> { snackbar.showSnackbar(unconfirmed); AppGraph.billing.consumeStatus() }
            is BillingStatus.Failed -> { snackbar.showSnackbar(failed); AppGraph.billing.consumeStatus() }
            else -> Unit
        }
    }
    val currentPlan = me?.plan ?: "free"

    ToolScaffold(title = stringResource(R.string.plans_title), onBack = onBack) { p ->
        Column(
            Modifier.fillMaxSize().padding(p).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconTile(Icons.Rounded.AutoAwesome, size = 44.dp)
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.plans_headline), style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.SemiBold))
                    Text(stringResource(R.string.credits_free_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
                }
            }
            if (status == BillingStatus.Unavailable) InfoBanner(failed, tone = BannerTone.Warning)
            if (user == null) {
                InfoBanner(stringResource(R.string.plan_sign_in_needed), actionText = stringResource(R.string.auth_sign_in), onAction = { nav.openSignIn() })
            }
            SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                SegmentedButton(!yearly, { yearly = false }, SegmentedButtonDefaults.itemShape(0, 2)) { Text(stringResource(R.string.plan_monthly)) }
                SegmentedButton(yearly, { yearly = true }, SegmentedButtonDefaults.itemShape(1, 2)) { Text(stringResource(R.string.plan_yearly)) }
            }
            config.effectivePlans.forEach { plan ->
                val productId = plan.productIds[if (yearly) "yearly" else "monthly"]
                val storePrice = productId?.let { offers[it]?.formattedPrice }
                val price = storePrice ?: (if (yearly) plan.priceYearly else plan.priceMonthly) ?: ""
                val isCurrent = plan.id == currentPlan || (productId != null && productId in active)
                PlanCard(
                    plan = plan,
                    price = price,
                    yearly = yearly,
                    current = isCurrent,
                    highlighted = plan.id == "plus",
                    onBuy = if (productId == null || isCurrent) null else {
                        {
                            val activity = context.findActivity()
                            when {
                                user == null -> nav.openSignIn()
                                activity == null || !AppGraph.billing.purchase(activity, productId, playAccountId(user.uid)) ->
                                    AppGraph.billing.load()
                            }
                        }
                    },
                )
            }
            offers[Plan.CREDIT_PACK]?.let { pack ->
                OutlineButton(stringResource(R.string.plan_credit_pack, pack.formattedPrice), {
                    val activity = context.findActivity()
                    if (user == null) nav.openSignIn() else if (activity != null) AppGraph.billing.purchase(activity, Plan.CREDIT_PACK, playAccountId(user.uid))
                }, Modifier.fillMaxWidth())
            }
            Text(stringResource(R.string.plan_cost_note), style = MaterialTheme.typography.bodySmall, color = Snapdeft.colors.ink2)
            OutlineButton(stringResource(R.string.plan_restore), { AppGraph.billing.restore() }, Modifier.fillMaxWidth())
            TextButton(onClick = { openUrl(context, "https://play.google.com/store/account/subscriptions?package=${context.packageName}") }, modifier = Modifier.align(Alignment.CenterHorizontally)) {
                Text(stringResource(R.string.plans_manage))
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun PlanCard(plan: Plan, price: String, yearly: Boolean, current: Boolean, highlighted: Boolean, onBuy: (() -> Unit)?) {
    val c = Snapdeft.colors
    Surface(
        shape = CardShape,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(if (highlighted) 2.dp else 1.dp, if (highlighted) c.accent else c.line),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(planLabel(plan.id), style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.SemiBold), modifier = Modifier.weight(1f))
                if (current) com.snapdeft.core.designsystem.Badge(stringResource(R.string.plan_current))
            }
            if (plan.id != "free") {
                Text(
                    stringResource(if (yearly) R.string.plan_per_year else R.string.plan_per_month, price),
                    style = MaterialTheme.typography.headlineSmall,
                )
            } else {
                Text(price.ifBlank { "$0" }, style = MaterialTheme.typography.headlineSmall)
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                AiBadge(showText = false)
                Text(
                    stringResource(
                        if (plan.creditsPeriod == "day") R.string.plan_credits_day else R.string.plan_credits_month,
                        "%,d".format(plan.credits),
                    ),
                    style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold),
                )
            }
            val features = listOf(stringResource(R.string.plan_feature_all_tools)) + plan.features.filterNot { it.startsWith("All tools") }
            features.forEach {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Check, null, tint = c.success, modifier = Modifier.size(18.dp))
                    Text(it, style = MaterialTheme.typography.bodyMedium)
                }
            }
            if (onBuy != null) {
                Spacer(Modifier.height(4.dp))
                GradientButton(stringResource(R.string.plan_subscribe, planLabel(plan.id)), onBuy, Modifier.fillMaxWidth(), height = 48.dp)
            }
        }
    }
}

