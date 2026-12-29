import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "../http";
import { getSecret } from "../integrations";
import { getStore } from "../store";
import { activePrices, getBillingConfig, PRODUCT_IDS, SECRET_IDS, slotForPrice, slotToPlan, type BillingConfig, type PriceSlot } from "./config";
import { applySubscription, grantCreditPack, once, type SubscriptionState } from "./entitlements";
import { paymentFromPaddle, saveReceipt, type PaddleTransaction } from "./receipts";
import { recordRevenue } from "./revenue";

const apiBase = (mode: "test" | "live") => (mode === "live" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com");

/**
 * Paddle-Signature: "ts=1671552777;h1=<hex>" (several h1 values during secret rotation).
 * h1 = HMAC-SHA256(secret, `${ts}:${rawBody}`). Rejects timestamps older than `toleranceSec`.
 */
export function verifyPaddleSignature(raw: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean {
  if (!header) return false;
  let ts = "";
  const sigs: string[] = [];
  for (const part of header.split(";")) {
    const [k, v] = part.split("=", 2).map((x) => x?.trim());
    if (k === "ts") ts = v ?? "";
    if (k === "h1" && v) sigs.push(v);
  }
  if (!/^\d{1,12}$/.test(ts) || !sigs.length) return false;
  if (Math.abs(nowSec - Number(ts)) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${ts}:${raw}`).digest();
  return sigs.some((h) => {
    if (!/^[0-9a-f]{64}$/i.test(h)) return false;
    return timingSafeEqual(expected, Buffer.from(h, "hex"));
  });
}

async function paddleApi<T>(mode: "test" | "live", path: string, body?: unknown): Promise<T> {
  const key = await getSecret(SECRET_IDS.paddleApi(mode));
  if (!key) throw new ApiError("provider_not_configured", "Payments aren't set up yet.");
  const res = await fetch(`${apiBase(mode)}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { detail?: string } };
  if (!res.ok || !json.data) {
    console.error("[snapdeft] paddle api", path, res.status, json.error?.detail ?? "");
    throw new ApiError("provider_error", "The payment provider couldn't start checkout. Please try again.");
  }
  return json.data;
}

export async function createPaddleCheckout(opts: { uid: string; slot: PriceSlot; cfg: BillingConfig }) {
  const price = activePrices(opts.cfg)[opts.slot];
  if (!price) throw new ApiError("provider_not_configured", "This plan isn't on sale on the website yet.");
  const existing = await getStore().getPlan(opts.uid);
  const customerId = existing?.source === "paddle" ? existing.customerId : undefined;
  const txn = await paddleApi<{ id: string }>(opts.cfg.mode, "/transactions", {
    items: [{ price_id: price, quantity: 1 }],
    custom_data: { uid: opts.uid, slot: opts.slot },
    collection_mode: "automatic",
    ...(customerId ? { customer_id: customerId } : {}),
  });
  return {
    transactionId: txn.id,
    clientToken: opts.cfg.mode === "live" ? opts.cfg.paddle.clientTokenLive : opts.cfg.paddle.clientTokenTest,
    environment: opts.cfg.mode === "live" ? ("production" as const) : ("sandbox" as const),
  };
}

export async function paddlePortal(customerId: string, subscriptionId: string | undefined, cfg: BillingConfig) {
  const s = await paddleApi<{ urls: { general: { overview: string } } }>(cfg.mode, `/customers/${encodeURIComponent(customerId)}/portal-sessions`, {
    ...(subscriptionId ? { subscription_ids: [subscriptionId] } : {}),
  });
  return { url: s.urls.general.overview };
}

interface PaddleSubscription {
  id: string;
  status: "active" | "trialing" | "past_due" | "paused" | "canceled";
  customer_id: string;
  items: { price: { id: string } }[];
  current_billing_period: { starts_at: string; ends_at: string } | null;
  scheduled_change: { action: "cancel" | "pause" | "resume" } | null;
  custom_data: Record<string, unknown> | null;
}

/** Pure mapping from a Paddle subscription entity. */
export function stateFromPaddleSubscription(sub: PaddleSubscription, cfg: BillingConfig, environment?: string): SubscriptionState | null {
  const plan = slotToPlan(slotForPrice(cfg, sub.items?.[0]?.price?.id));
  if (!plan) return null;
  return {
    plan: plan.plan,
    interval: plan.interval,
    source: "paddle",
    active: sub.status === "active" || sub.status === "trialing" || sub.status === "past_due",
    periodEnd: sub.current_billing_period?.ends_at ? new Date(sub.current_billing_period.ends_at) : null,
    productId: PRODUCT_IDS[`${plan.plan}.${plan.interval}`],
    autoRenew: sub.scheduled_change?.action !== "cancel" && sub.status !== "canceled",
    customerId: sub.customer_id,
    subscriptionId: sub.id,
    environment,
  };
}

export interface PaddleEvent {
  event_id: string;
  event_type: string;
  occurred_at: string;
  data: Record<string, unknown>;
}

export async function verifyPaddleEvent(raw: string, header: string | null): Promise<PaddleEvent & { mode: "test" | "live" }> {
  for (const mode of ["live", "test"] as const) {
    const secret = await getSecret(SECRET_IDS.paddleWebhook(mode));
    if (secret && verifyPaddleSignature(raw, header, secret)) {
      try {
        return { ...(JSON.parse(raw) as PaddleEvent), mode };
      } catch {
        throw new ApiError("invalid_request", "Body must be valid JSON.");
      }
    }
  }
  throw new ApiError("unauthorized", "Invalid Paddle signature.");
}

export async function handlePaddleEvent(ev: PaddleEvent & { mode: "test" | "live" }): Promise<"processed" | "duplicate" | "ignored"> {
  const isSub = ev.event_type.startsWith("subscription.");
  if (!isSub && ev.event_type !== "transaction.completed") return "ignored";
  return once(`paddle:${ev.event_id}`, async () => {
    const cfg = await getBillingConfig();
    // Secu28: once live, a sandbox purchase (test card) must never grant a real plan (CWE-840).
    if (ev.mode !== cfg.mode) return;
    const store = getStore();
    if (isSub) {
      const sub = ev.data as unknown as PaddleSubscription;
      const state = stateFromPaddleSubscription(sub, cfg, ev.mode);
      const uid = (sub.custom_data?.uid as string | undefined) ?? (await store.getBillingLink(`paddle:sub:${sub.id}`)) ?? (await store.getBillingLink(`paddle:${sub.customer_id}`));
      if (state && uid) await applySubscription(uid, state, cfg.graceDays);
      return;
    }
    const txn = ev.data as unknown as PaddleTransaction;
    const uid = txn.custom_data?.uid as string | undefined;
    if (!uid) return;
    if (txn.customer_id) await store.putBillingLink(`paddle:${txn.customer_id}`, uid);
    const slot = slotForPrice(cfg, txn.items?.[0]?.price?.id);
    if (slot === "credits") await grantCreditPack(uid, cfg.creditPack.credits, `paddle:${txn.id}`, "paddle");
    if (slot) {
      await recordRevenue("paddle", PRODUCT_IDS[slot], txn.id);
      await saveReceipt(uid, PRODUCT_IDS[slot], paymentFromPaddle(txn, ev.occurred_at, ev.mode), cfg.creditPack.credits);
    }
  });
}
