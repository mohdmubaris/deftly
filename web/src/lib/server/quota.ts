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

/** Transcription: 1 credit per started 10 minutes of audio (min 1, max 48). */
export const transcriptionCredits = (durationSec: number) => Math.min(48, Math.max(1, Math.ceil((Number.isFinite(durationSec) ? durationSec : 0) / 600)));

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

/** Spends `credits` AI credits, or throws `rate_limited` with a friendly message. */
const PLAN_RANK = { free: 0, plus: 1, pro: 2 } as const;

/**
 * Charges AI credits. `feature` (e.g. "background.ai") is checked against
 * settings.plans.featureMinPlan first, so some AI features can be subscribers-only.
 */
export async function consumeAiQuota(user: AuthedUser, settings: Settings, credits = 1, feature?: string): Promise<void> {
  if (await adminRoleFor(user).catch(() => null)) return;
  const plan = await planFor(user.uid);
  const need = feature ? settings.plans.featureMinPlan[feature] : undefined;
  if (need && PLAN_RANK[plan] < PLAN_RANK[need]) {
    throw new ApiError("forbidden", `This AI feature is part of Snapdeft ${settings.plans[need as "plus" | "pro"].name}. The free on-device version is still available.`);
  }
  const paid = plan !== "free";
  const limit = paid ? settings.plans[plan].creditsPerMonth : settings.limits.aiRequestsPerDay;
  const { allowed } = await getStore().consumeUsage(user.uid, paid ? utcMonth() : utcDay(), limit, credits);
  if (allowed) return;
  // Plan/free credits can't cover it: spend purchased credit-pack credits (the whole charge, never split).
  const bonus = await getStore().consumeBonusCredits(user.uid, credits).catch(() => ({ allowed: false, balance: 0 }));
  if (bonus.allowed) return;
  if (paid) {
    throw new ApiError("rate_limited", `You've used this month's ${limit} AI credits. They refill on the 1st (UTC).`, {
      "Retry-After": String(Math.ceil((nextUtcMonth().getTime() - Date.now()) / 1000)),
    });
  }
  throw new ApiError(
    "rate_limited",
    `You've used today's ${limit} free AI credits. They reset at midnight UTC — or get more with Plus. Everything on your device stays free.`,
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
