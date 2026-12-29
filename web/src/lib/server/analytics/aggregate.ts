import { z } from "zod";
import type { AnalyticsBucket, AnalyticsCounters, AnalyticsDelta, AnalyticsGrain } from "../store/types";
import type { ParsedUA } from "./ua";

/**
 * Anonymous, cookieless usage statistics. Events are folded into counters straight away;
 * raw events, IP addresses, user ids and emails are never stored.
 */
export const ANALYTICS_EVENTS = ["pageview", "tool_open", "tool_use", "ai_use", "signup", "ping"] as const;
export type AnalyticsEventType = (typeof ANALYTICS_EVENTS)[number];

const slug = z.string().regex(/^[a-z0-9][a-z0-9._-]{0,39}$/i);
const short = z.string().trim().min(1).max(60).regex(/^[\w .\-+@/]+$/);
export const collectEventSchema = z
  .object({
    type: z.enum(ANALYTICS_EVENTS),
    /** Page path only (no query/hash). */
    path: z.string().max(160).regex(/^\/[\w\-./~%@]*$/).optional(),
    /** Referrer domain only, e.g. "google.com". */
    ref: z.string().max(100).regex(/^[a-z0-9.-]+$/i).optional(),
    utm: z.object({ source: short.optional(), medium: short.optional(), campaign: short.optional() }).strict().optional(),
    tool: slug.optional(),
    action: slug.optional(),
    feature: slug.optional(),
    method: slug.optional(),
    /** First event of a new anonymous session (counts a visit). */
    newSession: z.boolean().optional(),
  })
  .strict();
export const collectSchema = z
  .object({
    /** Random per-tab session id kept in sessionStorage (apps: per launch). Hashed before storage. */
    sid: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
    platform: z.enum(["web", "ios", "android"]).optional().default("web"),
    appVersion: z.string().regex(/^[\w.+-]{1,20}$/).optional(),
    events: z.array(collectEventSchema).min(1).max(20),
  })
  .strict();
export type CollectBody = z.infer<typeof collectSchema>;
export type CollectEvent = z.infer<typeof collectEventSchema>;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Admin report query: a preset range or a custom UTC day range (≤ 400 days). */
export const rangeQuerySchema = z
  .object({
    range: z.enum(["60m", "24h", "7d", "30d", "custom"]).default("24h"),
    from: isoDay.optional(),
    to: isoDay.optional(),
    format: z.enum(["csv", "xlsx"]).optional(),
  })
  .refine((q) => q.range !== "custom" || Boolean(q.from && q.to && q.from <= q.to), { message: "Pick a start and an end date", path: ["from"] })
  .refine((q) => q.range !== "custom" || !q.from || !q.to || Date.parse(q.to) - Date.parse(q.from) <= 400 * 86_400_000, { message: "Pick up to 400 days", path: ["to"] });

export const minuteKey =(d: Date) => d.toISOString().slice(0, 16); // 2026-12-10T14:05
export const hourKey = (d: Date) => d.toISOString().slice(0, 13); // 2026-12-10T14
export const dayKey = (d: Date) => d.toISOString().slice(0, 10); // 2026-12-10

export const RETENTION_MS: Record<AnalyticsGrain, number> = {
  minute: 48 * 3600_000,
  hour: 8 * 86_400_000,
  day: 400 * 86_400_000,
};
export const ACTIVE_WINDOW_MIN = 5;

/** Keeps page keys bounded: lowercase, no trailing slash, at most 4 segments, 100 chars. */
export function normalizePath(path: string | undefined): string {
  if (!path) return "/";
  let p = path.split(/[?#]/)[0].toLowerCase();
  if (p.length > 1) p = p.replace(/\/+$/, "");
  const segs = p.split("/").filter(Boolean).slice(0, 4);
  return `/${segs.join("/")}`.slice(0, 100) || "/";
}

const clean = (v: string | undefined, fallback = "(none)") => (v ? v.toLowerCase().replace(/\s+/g, " ").slice(0, 60) : fallback);

export interface CollectContext {
  country: string;
  ua: ParsedUA;
  platform: "web" | "ios" | "android";
}

/** Counters for one request's events (all buckets get the same counters; hour buckets keep totals only). */
export function countersFor(events: CollectEvent[], ctx: CollectContext): AnalyticsCounters {
  const c: AnalyticsCounters = {};
  const inc = (k: string, n = 1) => (c[k] = (c[k] ?? 0) + n);
  let visitCounted = false;
  for (const e of events) {
    if (e.newSession && !visitCounted) {
      visitCounted = true;
      inc("t:visit");
      inc(`country:${ctx.country}`);
      inc(`device:${ctx.platform === "web" ? ctx.ua.device : ctx.ua.device === "tablet" ? "tablet" : "mobile"}`);
      inc(`os:${ctx.ua.os}`);
      inc(`browser:${ctx.platform === "web" ? ctx.ua.browser : "Snapdeft app"}`);
      inc(`platform:${ctx.platform}`);
      inc(`ref:${e.ref ? e.ref.toLowerCase().replace(/^www\./, "") : "(direct)"}`);
      if (e.utm && (e.utm.source || e.utm.medium || e.utm.campaign)) inc(`utm:${clean(e.utm.source)}|${clean(e.utm.medium)}|${clean(e.utm.campaign)}`);
    }
    switch (e.type) {
      case "pageview":
        inc("t:pv");
        inc(`page:${normalizePath(e.path)}`);
        break;
      case "tool_open":
        if (!e.tool) break;
        inc("t:tool_open");
        inc(`tool_open:${e.tool.toLowerCase()}`);
        break;
      case "tool_use":
        if (!e.tool) break;
        inc("t:tool_use");
        inc(`tool_use:${e.tool.toLowerCase()}`);
        if (e.action) inc(`tool_action:${e.tool.toLowerCase()}/${e.action.toLowerCase()}`);
        break;
      case "ai_use":
        if (!e.feature) break;
        inc("t:ai_use");
        inc(`ai:${e.feature.toLowerCase()}`);
        break;
      case "signup":
        inc("t:signup");
        inc(`signup:${(e.method ?? "unknown").toLowerCase()}`);
        break;
    }
  }
  return c;
}

const totalsOnly = (c: AnalyticsCounters) => Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith("t:")));

/** Turns one request into a store delta (minute + hour + day buckets, plus the hashed session). */
export function deltaFor(counters: AnalyticsCounters, hashedSid: string, now: Date): AnalyticsDelta {
  const t = now.getTime();
  const m = minuteKey(now);
  return {
    // A "still here" ping only marks the session as active; it has nothing to count.
    buckets: !Object.keys(counters).length ? [] : [
      { grain: "minute", key: m, counters, expireAt: t + RETENTION_MS.minute },
      { grain: "hour", key: hourKey(now), counters: totalsOnly(counters), expireAt: t + RETENTION_MS.hour },
      { grain: "day", key: dayKey(now), counters, expireAt: t + RETENTION_MS.day },
    ],
    sessions: [{ key: m, ids: [hashedSid], expireAt: t + 30 * 60_000 }],
  };
}

/** Merges many deltas so a flush writes each bucket once. */
export function mergeDeltas(deltas: AnalyticsDelta[]): AnalyticsDelta {
  const buckets = new Map<string, AnalyticsDelta["buckets"][number]>();
  const sessions = new Map<string, { key: string; ids: Set<string>; expireAt: number }>();
  for (const d of deltas) {
    for (const b of d.buckets) {
      const id = `${b.grain}|${b.key}`;
      const cur = buckets.get(id) ?? { grain: b.grain, key: b.key, counters: {}, expireAt: b.expireAt };
      for (const [k, v] of Object.entries(b.counters)) cur.counters[k] = (cur.counters[k] ?? 0) + v;
      cur.expireAt = Math.max(cur.expireAt, b.expireAt);
      buckets.set(id, cur);
    }
    for (const s of d.sessions) {
      const cur = sessions.get(s.key) ?? { key: s.key, ids: new Set<string>(), expireAt: s.expireAt };
      s.ids.forEach((i) => cur.ids.add(i));
      sessions.set(s.key, cur);
    }
  }
  return {
    buckets: [...buckets.values()].filter((b) => Object.keys(b.counters).length > 0),
    sessions: [...sessions.values()].map((s) => ({ key: s.key, ids: [...s.ids], expireAt: s.expireAt })),
  };
}

// ───────── Reports ─────────
export interface Row {
  key: string;
  count: number;
}
export interface SeriesPoint {
  t: string;
  pageviews: number;
  visits: number;
}
export interface AnalyticsReport {
  totals: { pageviews: number; visits: number; toolOpens: number; toolUses: number; aiUses: number; signups: number; purchases: number; revenueCents: number };
  series: SeriesPoint[];
  countries: Row[];
  devices: Row[];
  os: Row[];
  browsers: Row[];
  platforms: Row[];
  pages: Row[];
  tools: { tool: string; opens: number; uses: number }[];
  toolActions: Row[];
  ai: Row[];
  referrers: Row[];
  utm: { source: string; medium: string; campaign: string; count: number }[];
  signups: Row[];
  /** Purchases by product id and estimated list-price revenue (cents) by source. */
  purchases: Row[];
  revenue: Row[];
}

export function sumCounters(buckets: AnalyticsBucket[]): AnalyticsCounters {
  const out: AnalyticsCounters = {};
  for (const b of buckets) for (const [k, v] of Object.entries(b.counters)) out[k] = (out[k] ?? 0) + v;
  return out;
}

function byPrefix(c: AnalyticsCounters, prefix: string, limit: number): Row[] {
  const rows: Row[] = [];
  for (const [k, v] of Object.entries(c)) if (k.startsWith(`${prefix}:`) && v > 0) rows.push({ key: k.slice(prefix.length + 1), count: v });
  return rows.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)).slice(0, limit);
}

/** Every key between from and to (inclusive) for a grain, so charts show gaps as zero. */
export function bucketKeys(grain: AnalyticsGrain, from: Date, to: Date): string[] {
  const step = grain === "minute" ? 60_000 : grain === "hour" ? 3600_000 : 86_400_000;
  const fmt = grain === "minute" ? minuteKey : grain === "hour" ? hourKey : dayKey;
  const keys: string[] = [];
  const start = new Date(Math.floor(from.getTime() / step) * step);
  for (let t = start.getTime(); t <= to.getTime() && keys.length < 5000; t += step) keys.push(fmt(new Date(t)));
  return keys;
}

export function buildReport(dimBuckets: AnalyticsBucket[], seriesBuckets: AnalyticsBucket[], seriesKeys: string[], limit = 50): AnalyticsReport {
  const c = sumCounters(dimBuckets);
  const n = (k: string) => c[k] ?? 0;
  const byKey = new Map(seriesBuckets.map((b) => [b.key, b.counters]));
  const opens = byPrefix(c, "tool_open", 1000);
  const uses = byPrefix(c, "tool_use", 1000);
  const toolIds = [...new Set([...opens, ...uses].map((r) => r.key))];
  return {
    totals: { pageviews: n("t:pv"), visits: n("t:visit"), toolOpens: n("t:tool_open"), toolUses: n("t:tool_use"), aiUses: n("t:ai_use"), signups: n("t:signup"), purchases: n("t:purchase"), revenueCents: n("t:revenue_cents") },
    series: seriesKeys.map((t) => ({ t, pageviews: byKey.get(t)?.["t:pv"] ?? 0, visits: byKey.get(t)?.["t:visit"] ?? 0 })),
    countries: byPrefix(c, "country", limit),
    devices: byPrefix(c, "device", limit),
    os: byPrefix(c, "os", limit),
    browsers: byPrefix(c, "browser", limit),
    platforms: byPrefix(c, "platform", limit),
    pages: byPrefix(c, "page", limit),
    tools: toolIds
      .map((tool) => ({ tool, opens: c[`tool_open:${tool}`] ?? 0, uses: c[`tool_use:${tool}`] ?? 0 }))
      .sort((a, b) => b.opens + b.uses - (a.opens + a.uses))
      .slice(0, limit),
    toolActions: byPrefix(c, "tool_action", limit),
    ai: byPrefix(c, "ai", limit),
    referrers: byPrefix(c, "ref", limit),
    utm: byPrefix(c, "utm", limit).map((r) => {
      const [source, medium, campaign] = r.key.split("|");
      return { source, medium, campaign, count: r.count };
    }),
    signups: byPrefix(c, "signup", limit),
    purchases: byPrefix(c, "purchase", limit),
    revenue: byPrefix(c, "rev", limit),
  };
}
