import "server-only";
import { createHash } from "node:crypto";
import { env } from "../env";
import { getStore } from "../store";
import type { AnalyticsBucket, AnalyticsDelta } from "../store/types";
import { createBucketReader } from "./reader";
import {
  ACTIVE_WINDOW_MIN,
  bucketKeys,
  buildReport,
  dayKey,
  deltaFor,
  hourKey,
  mergeDeltas,
  minuteKey,
  type AnalyticsReport,
} from "./aggregate";

/**
 * Per-instance write buffer: events are folded into counters in memory and flushed at most every
 * FLUSH_MS, so busy buckets aren't written once per event (Firestore docs prefer ≤1 write/sec).
 */
const FLUSH_MS = 1000;
const g = globalThis as unknown as { __snapdeftAnalytics?: { pending: AnalyticsDelta[]; lastFlush: number; flushing: Promise<void> | null } };
const state = (g.__snapdeftAnalytics ??= { pending: [], lastFlush: 0, flushing: null });

/** One-way hash of the anonymous session id, salted per day so ids can't be linked across days. */
export function hashSession(sid: string, now = new Date()): string {
  const salt = process.env.SNAPDEFT_ANALYTICS_SALT || env.encryptionKey || "snapdeft-dev-analytics";
  return createHash("sha256").update(`${salt}|${dayKey(now)}|${sid}`).digest("base64url").slice(0, 16);
}

export function enqueue(delta: AnalyticsDelta) {
  state.pending.push(delta);
  if (state.pending.length > 5000) state.pending.splice(0, state.pending.length - 5000); // memory guard
}

/** Writes everything buffered. Safe to call concurrently. */
export async function flushNow(): Promise<void> {
  if (state.flushing) return state.flushing;
  if (!state.pending.length) return;
  const batch = state.pending.splice(0);
  state.lastFlush = Date.now();
  state.flushing = getStore()
    .addAnalytics(mergeDeltas(batch))
    .catch((e) => console.error("[snapdeft] analytics flush failed", e instanceof Error ? e.message : e))
    .finally(() => {
      state.flushing = null;
    });
  return state.flushing;
}

/**
 * Called before each collect request is answered: waits until the flush window opens (at most a second), then writes.
 * It must finish inside the request, because the server may be paused as soon as it has answered.
 */
export async function flushSoon(): Promise<void> {
  const wait = state.lastFlush + FLUSH_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, Math.min(wait, FLUSH_MS)));
  if (state.flushing) await state.flushing;
  await flushNow();
}

// ───────── Reading ─────────
const readBuckets = createBucketReader((grain, from, to) => getStore().readAnalytics(grain, from, to));
const floorTo = (ms: number, step: number) => new Date(Math.floor(ms / step) * step);

export type RangeId = "60m" | "24h" | "7d" | "30d" | "custom";

export interface ResolvedRange {
  from: Date;
  to: Date;
  /** Series granularity. */
  grain: "minute" | "hour" | "day";
  /** Where breakdowns come from. */
  dimGrain: "minute" | "day";
}

export function resolveRange(range: RangeId, fromDay?: string, toDay?: string, now = new Date()): ResolvedRange {
  switch (range) {
    case "60m":
      return { from: new Date(now.getTime() - 59 * 60_000), to: now, grain: "minute", dimGrain: "minute" };
    case "24h":
      return { from: floorTo(now.getTime() - 23 * 3600_000, 3600_000), to: now, grain: "hour", dimGrain: "minute" };
    case "7d":
      return { from: floorTo(now.getTime() - 6 * 86_400_000, 86_400_000), to: now, grain: "hour", dimGrain: "day" };
    case "30d":
      return { from: new Date(now.getTime() - 29 * 86_400_000), to: now, grain: "day", dimGrain: "day" };
    case "custom": {
      const from = new Date(`${fromDay}T00:00:00.000Z`);
      const to = new Date(`${toDay}T23:59:59.999Z`);
      return { from, to, grain: "day", dimGrain: "day" };
    }
  }
}

const keyFor = { minute: minuteKey, hour: hourKey, day: dayKey };

export async function readReport(r: ResolvedRange, limit = 50): Promise<AnalyticsReport & { range: { from: string; to: string; grain: string } }> {
  await flushNow().catch(() => undefined);
  const seriesKeys = bucketKeys(r.grain, r.from, r.to);
  const seriesP = readBuckets(r.grain, keyFor[r.grain](r.from), keyFor[r.grain](r.to));
  const dimsP: Promise<AnalyticsBucket[]> =
    r.dimGrain === r.grain ? seriesP : readBuckets(r.dimGrain, keyFor[r.dimGrain](r.from), keyFor[r.dimGrain](r.to));
  const [series, dims] = await Promise.all([seriesP, dimsP]);
  return { ...buildReport(dims, series, seriesKeys, limit), range: { from: r.from.toISOString(), to: r.to.toISOString(), grain: r.grain } };
}

/** Distinct anonymous sessions in the last 5 minutes, plus what they're looking at. */
export async function readLive(now = new Date()) {
  const store = getStore();
  await flushNow().catch(() => undefined);
  const from = new Date(now.getTime() - (ACTIVE_WINDOW_MIN - 1) * 60_000);
  const keys = bucketKeys("minute", from, now);
  const [activeNow, buckets] = await Promise.all([store.countActiveSessions(keys), readBuckets("minute", keys[0], keys[keys.length - 1])]);
  const rep = buildReport(buckets, buckets, keys, 8);
  return { activeNow, at: now.toISOString(), pageviews: rep.totals.pageviews, pages: rep.pages, countries: rep.countries, series: rep.series };
}

/** Server-side counters (no session, no person): e.g. purchases and estimated revenue. */
export function recordServerCounters(counters: Record<string, number>, now = new Date()) {
  const d = deltaFor(counters, "", now);
  d.sessions = [];
  enqueue(d);
  void flushSoon();
}
