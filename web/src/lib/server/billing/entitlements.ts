import "server-only";
import { audit } from "../audit";
import { getStore } from "../store";
import type { PlanRecord } from "../store/types";

export type PurchaseSource = "stripe" | "paddle" | "appstore" | "play";

export interface SubscriptionState {
  plan: "plus" | "pro";
  interval: "month" | "year";
  source: PurchaseSource;
  /** True while the user should have access (active, trialing, in grace/billing retry, cancelled-but-paid-up). */
  active: boolean;
  /** End of the paid period. Grace days are added on top. */
  periodEnd: Date | null;
  productId: string;
  autoRenew: boolean;
  customerId?: string;
  subscriptionId: string;
  environment?: string;
}

const DAY = 86_400_000;

/** Pure: the PlanRecord a subscription state maps to (null = no access from this purchase). */
export function planRecordFor(uid: string, s: SubscriptionState, graceDays: number, now = new Date()): PlanRecord | null {
  if (!s.active) return null;
  const expires = s.periodEnd ? new Date(s.periodEnd.getTime() + graceDays * DAY) : null;
  if (expires && expires.getTime() < now.getTime()) return null;
  return {
    uid,
    plan: s.plan,
    source: s.source,
    expiresAt: expires ? expires.toISOString() : null,
    updatedAt: now.toISOString(),
    updatedBy: `billing:${s.source}`,
    productId: s.productId,
    interval: s.interval,
    autoRenew: s.autoRenew,
    ...(s.customerId ? { customerId: s.customerId } : {}),
    subscriptionId: s.subscriptionId,
    ...(s.environment ? { environment: s.environment } : {}),
  };
}

/**
 * Sets or clears the user's plan from a purchase. Clearing only removes a plan that came from the
 * same subscription, so an admin gift or another store's subscription is never wiped by mistake.
 */
export async function applySubscription(uid: string, s: SubscriptionState, graceDays: number): Promise<"set" | "cleared" | "kept"> {
  const store = getStore();
  const rec = planRecordFor(uid, s, graceDays);
  if (rec) {
    await store.putPlan(rec);
    if (rec.customerId) await store.putBillingLink(`${s.source}:${rec.customerId}`, uid);
    await store.putBillingLink(`${s.source}:sub:${s.subscriptionId}`, uid);
    await audit(`billing:${s.source}`, "billing.plan", uid, { plan: rec.plan, interval: rec.interval, expiresAt: rec.expiresAt, autoRenew: rec.autoRenew });
    return "set";
  }
  const current = await store.getPlan(uid);
  if (current && current.source === s.source && (!current.subscriptionId || current.subscriptionId === s.subscriptionId)) {
    await store.removePlan(uid);
    await audit(`billing:${s.source}`, "billing.plan.end", uid, { subscriptionId: s.subscriptionId });
    return "cleared";
  }
  return "kept";
}

/** Adds a purchased credit pack exactly once per purchase id. */
export async function grantCreditPack(uid: string, credits: number, purchaseKey: string, source: PurchaseSource): Promise<boolean> {
  const store = getStore();
  if (!(await store.claimEvent(`credits:${purchaseKey}`))) return false;
  try {
    const balance = await store.addBonusCredits(uid, credits);
    await audit(`billing:${source}`, "billing.credits", uid, { credits, balance });
    return true;
  } catch (e) {
    await store.releaseEvent(`credits:${purchaseKey}`).catch(() => undefined);
    throw e;
  }
}

/** Runs a webhook handler once per provider event id; un-claims on failure so retries work. */
export async function once(key: string, fn: () => Promise<void>): Promise<"processed" | "duplicate"> {
  const store = getStore();
  if (!(await store.claimEvent(key))) return "duplicate";
  try {
    await fn();
    return "processed";
  } catch (e) {
    await store.releaseEvent(key).catch(() => undefined);
    throw e;
  }
}
