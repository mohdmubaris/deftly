import type { AnalyticsBucket, AnalyticsGrain } from "../store/types";

type Read = (grain: AnalyticsGrain, fromKey: string, toKey: string) => Promise<AnalyticsBucket[]>;
interface Cached { from: string; upto: string; at: number; buckets: Map<string, AnalyticsBucket> }

const SETTLE_MS = 3 * 60_000;
const FULL_REREAD_MS = 15 * 60_000;
const LEN: Record<AnalyticsGrain, number> = { minute: 16, hour: 13, day: 10 };

/**
 * Minutes, hours and days that are over no longer change, so they are remembered and only the current
 * ones are read again. That makes refreshing the dashboard every few seconds cheap.
 * Everything is read afresh every 15 minutes, in case something arrived late.
 */
export function createBucketReader(read: Read, clock: () => number = Date.now) {
  const caches = new Map<AnalyticsGrain, Cached>();
  return async (grain: AnalyticsGrain, fromKey: string, toKey: string): Promise<AnalyticsBucket[]> => {
    const now = clock();
    const settled = new Date(now - SETTLE_MS).toISOString().slice(0, LEN[grain]); // first key that may still change
    let c = caches.get(grain);
    if (!c || now - c.at > FULL_REREAD_MS || fromKey < c.from || fromKey > c.upto) {
      if (toKey < settled) return read(grain, fromKey, toKey); // a closed period in the past: nothing to refresh
      c = { from: fromKey, upto: fromKey, at: now, buckets: new Map() };
      caches.set(grain, c);
    }
    const old = [...c.buckets.values()].filter((b) => b.key >= fromKey && b.key <= toKey && b.key < c.upto);
    if (toKey < c.upto) return old.sort((a, b) => (a.key < b.key ? -1 : 1));
    const upto = c.upto;
    const fresh = await read(grain, upto, toKey);
    if (toKey >= settled && settled > c.upto) {
      for (const b of fresh) if (b.key < settled) c.buckets.set(b.key, b);
      c.upto = settled;
    }
    return [...old, ...fresh].sort((a, b) => (a.key < b.key ? -1 : 1));
  };
}
