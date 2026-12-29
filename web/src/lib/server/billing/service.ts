import "server-only";
import { site } from "@/lib/site";
import { env } from "../env";
import { getStore } from "../store";
import { appAccountTokenFor } from "./apple";
import { getBillingConfig, webCheckoutReady, type BillingConfig } from "./config";

/** Checkout return URLs: the canonical site URL in production (never the Host header). */
export function returnOrigin(req: Request): string {
  return env.isProd ? site.url.replace(/\/$/, "") : new URL(req.url).origin;
}

export interface PublicBilling {
  purchasesEnabled: boolean;
  /** Web checkout available (gateway configured). */
  webCheckout: boolean;
  gateway: "stripe" | "paddle" | null;
  paddle: { clientToken: string; environment: "sandbox" | "production" } | null;
  creditPack: { enabled: boolean; credits: number; price: number; productId: string };
}

export async function publicBilling(purchasesEnabled: boolean, cfg?: BillingConfig): Promise<PublicBilling> {
  const c = cfg ?? (await getBillingConfig());
  const ready = purchasesEnabled && (await webCheckoutReady(c));
  return {
    purchasesEnabled,
    webCheckout: ready,
    gateway: ready && c.gateway !== "none" ? c.gateway : null,
    paddle:
      ready && c.gateway === "paddle"
        ? { clientToken: c.mode === "live" ? c.paddle.clientTokenLive : c.paddle.clientTokenTest, environment: c.mode === "live" ? "production" : "sandbox" }
        : null,
    creditPack: { enabled: c.creditPack.enabled, credits: c.creditPack.credits, price: c.creditPack.price, productId: "snapdeft.credits.100" },
  };
}

/** The signed-in user's subscription for the account page and the apps. */
export async function subscriptionFor(uid: string) {
  const store = getStore();
  const cfg = await getBillingConfig();
  const [rec, bonus] = await Promise.all([store.getPlan(uid), store.getBonusCredits(uid)]);
  const token = appAccountTokenFor(uid);
  // Lets App Store / Play notifications find the user even before the app calls /verify.
  if (!(await store.getBillingLink(`aat:${token}`))) await store.putBillingLink(`aat:${token}`, uid);
  const active = rec && (!rec.expiresAt || Date.parse(rec.expiresAt) > Date.now()) ? rec : null;
  let manage: { kind: "portal" | "appstore" | "play" | "none"; url: string | null } = { kind: "none", url: null };
  if (active?.source === "stripe" || active?.source === "paddle") manage = { kind: "portal", url: null };
  else if (active?.source === "appstore") manage = { kind: "appstore", url: "https://apps.apple.com/account/subscriptions" };
  else if (active?.source === "play")
    manage = {
      kind: "play",
      url: `https://play.google.com/store/account/subscriptions${active.productId && cfg.google.packageName ? `?sku=${encodeURIComponent(active.productId)}&package=${encodeURIComponent(cfg.google.packageName)}` : ""}`,
    };
  return {
    plan: active?.plan ?? "free",
    source: active?.source ?? null,
    interval: active?.interval ?? null,
    /** Renewal (or end) date. For admin gifts this is the gift end, or null for no end. */
    renewsAt: active?.expiresAt ?? null,
    autoRenew: active?.autoRenew ?? null,
    manage,
    bonusCredits: bonus,
    /** Pass to StoreKit as appAccountToken and to Play Billing as obfuscatedAccountId. */
    appAccountToken: token,
  };
}
