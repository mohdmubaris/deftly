import "server-only";
import type { PlanId, Settings } from "@/lib/config-schema";
import { adminRoleFor } from "./admins";
import type { AuthedUser } from "./auth";
import { ApiError } from "./http";
import { getStore } from "./store";

/**
 * AI credits. Everything that runs on the device is free and unlimited; only AI features spend credits.
 * Free: `limits.aiRequestsPerDay` credits per UTC day. Plus/Pro: `plans.<id>.creditsPerMonth` per UTC month.
 * Admins are unlimited.
 */
export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);
export const utcMonth = (d = new Date()) => `m${d.toISOString().slice(0, 7)}`;

export function secondsUntilUtcMidnight(now = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}
export function nextUtcMonth(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** Free credits of everyone together count here, so free use has a known ceiling. Kept apart from people's own counters. */
const FREE_POOL = "_free";
const poolDay = () => `pool-${utcDay()}`;
export const freePoolUsed = () => getStore().getUsage(FREE_POOL, poolDay());

export interface CreditStatus {
  plan: PlanId;
  unlimited: boolean;
  period: "day" | "month";
  used: number;
  limit: number | null;
  resetsAt: string;
  /** Purchased credit-pack credits, used after the plan/free credits. Never expire. */
  bonus: number;
}

export async function planFor(uid: string): Promise<PlanId> {
  const rec = await getStore().getPlan(uid).catch(() => null);
  if (!rec) return "free";
  if (rec.expiresAt && new Date(rec.expiresAt).getTime() < Date.now()) return "free";
  return rec.plan;
}

export async function creditStatus(user: AuthedUser, settings: Settings): Promise<CreditStatus> {
  const [role, plan] = await Promise.all([adminRoleFor(user).catch(() => null), planFor(user.uid)]);
  const paid = plan !== "free";
  const key = paid ? utcMonth() : utcDay();
  const [used, bonus] = await Promise.all([getStore().getUsage(user.uid, key), getStore().getBonusCredits(user.uid).catch(() => 0)]);
  return {
    bonus,
    plan,
    unlimited: Boolean(role),
    period: paid ? "month" : "day",
    used,
    limit: role ? null : paid ? settings.plans[plan].creditsPerMonth : settings.limits.aiRequestsPerDay,
    resetsAt: (paid ? nextUtcMonth() : new Date(Date.now() + secondsUntilUtcMidnight() * 1000)).toISOString(),
  };
}

export type Refund = () => Promise<void>;
const noRefund: Refund = async () => {};

/** Charges, runs the AI, and gives the credits back when the AI service (not the person's input) failed. */
export async function withAiCredits<T>(user: AuthedUser, settings: Settings, credits: number, feature: string | undefined, run: () => Promise<T>): Promise<T> {
  const refund = await consumeAiQuota(user, settings, credits, feature);
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof ApiError) || e.code === "provider_error" || e.code === "provider_not_configured") await refund().catch(() => {});
    throw e;
  }
}

/** Spends `credits` AI credits, or throws `rate_limited` with a friendly message. */
const PLAN_RANK = { free: 0, plus: 1, pro: 2 } as const;

/** Some AI features can be for subscribers only (settings.plans.featureMinPlan). Returns the person's plan. */
export async function assertPlanFor(user: AuthedUser, settings: Settings, feature: string): Promise<PlanId> {
  const plan = await planFor(user.uid);
  const need = settings.plans.featureMinPlan[feature];
  if (need && PLAN_RANK[plan] < PLAN_RANK[need] && !(await adminRoleFor(user).catch(() => null))) {
    throw new ApiError("forbidden", `This AI feature is part of Snapdeft ${settings.plans[need as "plus" | "pro"].name}. The free on-device version is still available.`);
  }
  return plan;
}

/**
 * Charges AI credits. `feature` (e.g. "background.ai") is checked against
 * settings.plans.featureMinPlan first, so some AI features can be subscribers-only.
 */
export async function consumeAiQuota(user: AuthedUser, settings: Settings, credits = 1, feature?: string): Promise<Refund> {
  if (await adminRoleFor(user).catch(() => null)) return noRefund;
  const plan = feature ? await assertPlanFor(user, settings, feature) : await planFor(user.uid);
  const paid = plan !== "free";
  const limit = paid ? settings.plans[plan].creditsPerMonth : settings.limits.aiRequestsPerDay;
  const period = paid ? utcMonth() : utcDay();
  const giveBack = (who: string, when: string) => getStore().consumeUsage(who, when, Number.MAX_SAFE_INTEGER, -credits);
  let poolEmpty = false;
  const { allowed } = await getStore().consumeUsage(user.uid, period, limit, credits);
  if (allowed && paid) return async () => void (await giveBack(user.uid, period));
  if (allowed) {
    const day = poolDay();
    if ((await getStore().consumeUsage(FREE_POOL, day, settings.limits.freePoolPerDay, credits)).allowed)
      return async () => void (await Promise.all([giveBack(user.uid, period), giveBack(FREE_POOL, day)]));
    await giveBack(user.uid, period);
    poolEmpty = true;
  }
  // Plan/free credits can't cover it: spend purchased credit-pack credits (the whole charge, never split).
  const bonus = await getStore().consumeBonusCredits(user.uid, credits).catch(() => ({ allowed: false, balance: 0 }));
  if (bonus.allowed) return async () => void (await getStore().addBonusCredits(user.uid, credits));
  if (poolEmpty) throw new ApiError("rate_limited", "Today's free AI has all been used. It's back at midnight UTC, or get your own credits with Plus.", { "Retry-After": String(secondsUntilUtcMidnight()) });
  if (paid) {
    throw new ApiError("rate_limited", `You've used this month's ${limit} AI credits. They refill on the 1st (UTC).`, {
      "Retry-After": String(Math.ceil((nextUtcMonth().getTime() - Date.now()) / 1000)),
    });
  }
  throw new ApiError(
    "rate_limited",
    credits > limit && limit > 0
      ? `This needs ${credits} AI credits and the free plan has ${limit} a day. Plus gives you ${settings.plans.plus.creditsPerMonth} a month.`
      : `You've used today's ${limit} free AI credits. They reset at midnight UTC — or get more with Plus. Everything on your device stays free.`,
    { "Retry-After": String(secondsUntilUtcMidnight()) },
  );
}

/** Settles a cost that is only known afterwards: spends what's available, then records the rest as over the limit. */
export async function chargeOverage(user: AuthedUser, settings: Settings, credits: number): Promise<void> {
  try {
    await consumeAiQuota(user, settings, credits);
  } catch (e) {
    if (!(e instanceof ApiError) || e.code !== "rate_limited") throw e;
    const paid = (await planFor(user.uid)) !== "free";
    await getStore().consumeUsage(user.uid, paid ? utcMonth() : utcDay(), Number.MAX_SAFE_INTEGER, credits);
  }
}
