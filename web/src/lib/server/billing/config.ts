import "server-only";
import { z } from "zod";
import { getSecret } from "../integrations";
import { getStore } from "../store";

/**
 * Billing setup (dashboard → Payments). Non-secret values live in config/billing; every secret
 * (API keys, webhook secrets, the App Store .p8 key, the Play service account) is stored through the
 * encrypted integrations store and is never sent back to the browser.
 */
export const PRODUCT_IDS = {
  "plus.month": "snapdeft.plus.monthly",
  "plus.year": "snapdeft.plus.yearly",
  "pro.month": "snapdeft.pro.monthly",
  "pro.year": "snapdeft.pro.yearly",
  credits: "snapdeft.credits.100",
} as const;
export type PriceSlot = keyof typeof PRODUCT_IDS;
export const PRICE_SLOTS = Object.keys(PRODUCT_IDS) as PriceSlot[];

const priceId = z.union([z.literal(""), z.string().trim().regex(/^(price|pri)_[A-Za-z0-9]{6,80}$/, "Use a Stripe price_… or Paddle pri_… id")]);
const prices = z.object(Object.fromEntries(PRICE_SLOTS.map((s) => [s, priceId])) as Record<PriceSlot, typeof priceId>);
const emptyPrices = Object.fromEntries(PRICE_SLOTS.map((s) => [s, ""])) as Record<PriceSlot, string>;

export const billingConfigSchema = z.object({
  /** Web checkout gateway. Paddle = merchant of record (collects and remits tax for you). */
  gateway: z.enum(["none", "stripe", "paddle"]),
  mode: z.enum(["test", "live"]),
  stripe: z.object({ test: prices, live: prices }),
  paddle: z.object({
    test: prices,
    live: prices,
    /** Public client-side tokens (test_… / live_…) for Paddle.js. Not secret. */
    clientTokenTest: z.string().trim().max(80).regex(/^(|test_[A-Za-z0-9]+)$/, "Starts with test_"),
    clientTokenLive: z.string().trim().max(80).regex(/^(|live_[A-Za-z0-9]+)$/, "Starts with live_"),
  }),
  creditPack: z.object({ enabled: z.boolean(), credits: z.number().int().min(1).max(10_000), price: z.number().min(0).max(1000) }),
  apple: z.object({
    issuerId: z.string().trim().max(64).regex(/^([0-9a-f-]{36})?$/i, "A UUID from App Store Connect → Users and Access → Integrations").default(""),
    keyId: z.string().trim().max(20).regex(/^([A-Z0-9]{10})?$/, "10 characters, e.g. 2X9R4HXF34").default(""),
    bundleId: z.string().trim().max(155).regex(/^([A-Za-z0-9.-]+)?$/).default(""),
    environment: z.enum(["Production", "Sandbox"]).default("Production"),
    /** Accept sandbox purchases too (App Review and TestFlight use the sandbox). */
    allowSandbox: z.boolean().default(true),
  }),
  google: z.object({
    packageName: z.string().trim().max(155).regex(/^([A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+)?$/, "e.g. com.snapdeft.android").default(""),
    /** Audience configured on the Pub/Sub push subscription (usually the full RTDN URL). */
    rtdnAudience: z.string().trim().max(300).default(""),
    /** Service account the push subscription signs its OIDC token as (optional extra check). */
    rtdnServiceAccount: z.string().trim().max(200).default(""),
  }),
  /** Days of access kept after a period ends, while a renewal retries. */
  graceDays: z.number().int().min(0).max(16),
});
export type BillingConfig = z.infer<typeof billingConfigSchema>;

export const DEFAULT_BILLING: BillingConfig = {
  // Stays off until the Stripe keys and prices are saved in the dashboard (webCheckoutReady).
  gateway: "stripe",
  mode: "test",
  stripe: { test: { ...emptyPrices }, live: { ...emptyPrices } },
  paddle: { test: { ...emptyPrices }, live: { ...emptyPrices }, clientTokenTest: "", clientTokenLive: "" },
  creditPack: { enabled: false, credits: 100, price: 0.99 },
  apple: { issuerId: "", keyId: "", bundleId: "", environment: "Production", allowSandbox: true },
  google: { packageName: "", rtdnAudience: "", rtdnServiceAccount: "" },
  graceDays: 3,
};

/** Encrypted secrets (integration ids). Env fallbacks are defined in integrations.ts → BILLING_SECRETS. */
export const SECRET_IDS = {
  stripeSecret: (m: "test" | "live") => `stripe-secret-${m}`,
  stripeWebhook: (m: "test" | "live") => `stripe-webhook-${m}`,
  paddleApi: (m: "test" | "live") => `paddle-api-${m}`,
  paddleWebhook: (m: "test" | "live") => `paddle-webhook-${m}`,
  appleKey: "apple-iap-key",
  googleServiceAccount: "google-play-sa",
  googleRtdnToken: "google-rtdn-token",
} as const;

function deepMerge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== "object" || Array.isArray(over) || !base || typeof base !== "object") return (over === undefined ? base : over) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) if (k in out) out[k] = deepMerge(out[k], v);
  return out as T;
}

export function normalizeBilling(raw: unknown): BillingConfig {
  const r = billingConfigSchema.safeParse(deepMerge(DEFAULT_BILLING, raw));
  return r.success ? r.data : DEFAULT_BILLING;
}

export async function getBillingConfig(): Promise<BillingConfig> {
  try {
    return normalizeBilling(await getStore().getConfigDoc("billing"));
  } catch {
    return DEFAULT_BILLING;
  }
}

export async function saveBillingConfig(c: BillingConfig) {
  await getStore().putConfigDoc("billing", c);
}

export const activePrices = (c: BillingConfig) => (c.gateway === "paddle" ? c.paddle[c.mode] : c.stripe[c.mode]);

/** Maps a gateway price id back to the plan it sells. */
export function slotForPrice(c: BillingConfig, gatewayPriceId: string | null | undefined): PriceSlot | null {
  if (!gatewayPriceId) return null;
  for (const g of [c.stripe.test, c.stripe.live, c.paddle.test, c.paddle.live]) {
    const hit = PRICE_SLOTS.find((s) => g[s] === gatewayPriceId);
    if (hit) return hit;
  }
  return null;
}

/** snapdeft.pro.yearly → { plan: "pro", interval: "year" }; credit packs and unknown ids → null. */
export function planForProduct(productId: string | null | undefined): { plan: "plus" | "pro"; interval: "month" | "year" } | null {
  const m = /^snapdeft\.(plus|pro)\.(monthly|yearly)$/.exec(productId ?? "");
  return m ? { plan: m[1] as "plus" | "pro", interval: m[2] === "yearly" ? "year" : "month" } : null;
}
export const slotToPlan = (slot: PriceSlot | null) => (slot && slot !== "credits" ? planForProduct(PRODUCT_IDS[slot]) : null);

/** Is web checkout ready (gateway chosen, keys present, at least one plan price set)? */
export async function webCheckoutReady(c: BillingConfig): Promise<boolean> {
  if (c.gateway === "none") return false;
  const p = activePrices(c);
  if (!PRICE_SLOTS.some((s) => s !== "credits" && p[s])) return false;
  if (c.gateway === "stripe") return Boolean(await getSecret(SECRET_IDS.stripeSecret(c.mode)));
  return Boolean((await getSecret(SECRET_IDS.paddleApi(c.mode))) && (c.mode === "live" ? c.paddle.clientTokenLive : c.paddle.clientTokenTest));
}
