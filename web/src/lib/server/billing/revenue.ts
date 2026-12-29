import "server-only";
import { recordServerCounters } from "../analytics/collector";
import { getSettings } from "../settings";
import { getStore } from "../store";
import { getBillingConfig, planForProduct, PRODUCT_IDS } from "./config";
import type { PurchaseSource } from "./entitlements";

/**
 * Counts a charge for the dashboard's revenue cards: purchases by product and source, and an
 * ESTIMATED gross amount at list price (settings currency, before tax and store/gateway fees).
 * Real payouts are in Stripe/Paddle, App Store Connect and Play Console.
 */
export async function recordRevenue(source: PurchaseSource, productId: string, chargeId: string) {
  try {
    if (!(await getStore().claimEvent(`rev:${source}:${chargeId}`))) return; // each charge counted once
    const [settings, cfg] = await Promise.all([getSettings(), getBillingConfig()]);
    const plan = planForProduct(productId);
    const price = plan ? settings.plans[plan.plan][plan.interval === "year" ? "yearly" : "monthly"] : productId === PRODUCT_IDS.credits ? cfg.creditPack.price : 0;
    const cents = Math.round(price * 100);
    recordServerCounters({ "t:purchase": 1, [`purchase:${productId}`]: 1, [`rev:${source}`]: cents, "t:revenue_cents": cents });
  } catch (e) {
    console.error("[snapdeft] revenue counter failed", e instanceof Error ? e.message : e);
  }
}
