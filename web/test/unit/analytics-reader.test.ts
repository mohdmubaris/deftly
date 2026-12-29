import { describe, expect, it } from "vitest";
import { createBucketReader } from "@/lib/server/analytics/reader";
import { resolveRange } from "@/lib/server/analytics/collector";
import type { AnalyticsBucket } from "@/lib/server/store/types";

const key = (t: number) => new Date(t).toISOString().slice(0, 16);

describe("analytics reader", () => {
  it("always matches the database while reading only what can still change", async () => {
    const db = new Map<string, number>();
    let now = Date.parse("2026-12-29T12:00:00Z");
    let docs = 0;
    const direct = (from: string, to: string): AnalyticsBucket[] => [...db].filter(([k]) => k >= from && k <= to).sort().map(([k, v]) => ({ key: k, counters: { "t:pv": v } }));
    const read = createBucketReader(async (_g, from, to) => {
      const r = direct(from, to);
      docs += r.length;
      return r;
    }, () => now);
    for (let i = 1440; i >= 0; i--) db.set(key(now - i * 60_000), 1);
    await read("minute", key(now - 1380 * 60_000), key(now));
    expect(docs).toBe(1381);
    docs = 0;
    for (let i = 0; i < 60; i++) {
      now += 5_000;
      db.set(key(now), (db.get(key(now)) ?? 0) + 1);
      const args = [key(now - 1380 * 60_000), key(now)] as const;
      expect(await read("minute", ...args)).toEqual(direct(...args));
    }
    expect(docs).toBeLessThan(60 * 6);
    // A shorter and a longer range, and one that ended long ago
    for (const [a, b] of [[60, 0], [1440, 0], [900, 600]]) {
      const args = [key(now - a * 60_000), key(now - b * 60_000)] as const;
      expect(await read("minute", ...args)).toEqual(direct(...args));
    }
  });

  it("charts and totals cover exactly the same time", () => {
    const now = new Date("2026-12-29T12:34:56Z");
    expect(resolveRange("24h", undefined, undefined, now).from.toISOString()).toBe("2026-12-28T13:00:00.000Z");
    expect(resolveRange("7d", undefined, undefined, now).from.toISOString()).toBe("2026-12-23T00:00:00.000Z");
  });
});
