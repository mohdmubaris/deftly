import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { CREDIT_ACTIONS, CREDIT_COST_USD, dearestCredit, providerCost, textCredits, transcriptionCredits, worstCaseProfit } from "@/lib/ai-pricing";
import { DEFAULT_SETTINGS, normalizeSettings } from "@/lib/config-schema";
import { ApiError } from "@/lib/server/http";
import { consumeAiQuota, freePoolUsed, utcDay, withAiCredits } from "@/lib/server/quota";
import { getStore } from "@/lib/server/store";

const user = (uid: string) => ({ uid, email: `${uid}@example.com`, emailVerified: true }) as Parameters<typeof consumeAiQuota>[0];
const withPool = (n: number) => ({ ...DEFAULT_SETTINGS, limits: { ...DEFAULT_SETTINGS.limits, freePoolPerDay: n } });

describe("pricing", () => {
  it("never sells a credit for less than it costs", () => {
    for (const a of CREDIT_ACTIONS) expect(providerCost(a, DEFAULT_SETTINGS.ai) / DEFAULT_SETTINGS.ai.credits[a], a).toBeLessThanOrEqual(CREDIT_COST_USD + 1e-9);
    expect(dearestCredit(DEFAULT_SETTINGS.ai.credits, DEFAULT_SETTINGS.ai)).toBeLessThanOrEqual(CREDIT_COST_USD + 1e-9);
  });
  it("leaves a profit on both plans even when every credit is used", () => {
    for (const p of [DEFAULT_SETTINGS.plans.plus, DEFAULT_SETTINGS.plans.pro]) {
      const w = worstCaseProfit(p);
      expect(w.monthly).toBeGreaterThan(1);
      expect(w.yearly).toBeGreaterThan(0.5);
    }
  });
  it("charges long texts and recordings by size", () => {
    expect(textCredits("Buy milk")).toBe(1);
    expect(textCredits("a".repeat(120_000))).toBe(3);
    expect(textCredits("م".repeat(42_000))).toBe(2);
    expect(textCredits("a".repeat(300_000))).toBe(30);
    expect(transcriptionCredits(30)).toBe(2);
    expect(transcriptionCredits(601)).toBe(22);
  });
  it("moves untouched old settings to the new prices and keeps edited ones", () => {
    const s = normalizeSettings({ ai: { model: "claude-opus-5-5", imageModel: "gpt-image-1", backgroundProvider: "removebg" }, plans: { plus: { monthly: 1.99, creditsPerMonth: 250 } } });
    expect(s.ai).toMatchObject({ model: "claude-haiku-5-5", imageModel: "gpt-image-2.5-flare", backgroundProvider: "photoroom" });
    expect(s.plans.plus).toMatchObject({ monthly: 2.99, creditsPerMonth: 250 });
    expect(normalizeSettings({ rev: 2, ai: { backgroundProvider: "removebg" } }).ai.backgroundProvider).toBe("removebg");
  });
});

describe("free use has a ceiling", () => {
  let n = 0;
  let id = "";
  beforeEach(() => (id = `pool${++n}`));
  it("stops free credits when the day's pool is used up, without charging the person", async () => {
    const before = await freePoolUsed();
    await consumeAiQuota(user(id), withPool(before + 2), 2);
    await expect(consumeAiQuota(user(`${id}b`), withPool(before + 2), 1)).rejects.toMatchObject({ code: "rate_limited", message: expect.stringContaining("free AI") });
    expect(await getStore().getUsage(`${id}b`, utcDay())).toBe(0);
  });
  it("lets paying customers through a used-up pool", async () => {
    await getStore().putPlan({ uid: id, plan: "plus", source: "admin", expiresAt: null, updatedAt: new Date().toISOString() } as Parameters<ReturnType<typeof getStore>["putPlan"]>[0]);
    await consumeAiQuota(user(id), withPool(0), 5);
  });
  it("gives credits back when the AI service fails, not when the request was wrong", async () => {
    const pool = await freePoolUsed();
    const s = withPool(1000);
    const fail = (code: "provider_error" | "invalid_request") => withAiCredits(user(id), s, 1, undefined, async () => { throw new ApiError(code, "x"); });
    await expect(fail("provider_error")).rejects.toThrow();
    expect(await getStore().getUsage(id, utcDay())).toBe(0);
    expect(await freePoolUsed()).toBe(pool);
    await expect(fail("invalid_request")).rejects.toThrow();
    expect(await getStore().getUsage(id, utcDay())).toBe(1);
  });
});
