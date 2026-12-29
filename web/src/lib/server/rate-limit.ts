import "server-only";

/**
 * Small per-instance sliding-window limiter for public endpoints (passkey sign-in).
 * Per instance only — put Cloud Armor / App Hosting rate limits in front for global limits.
 */
const g = globalThis as unknown as { __snapdeftRate?: Map<string, number[]> };
const hits = (g.__snapdeftRate ??= new Map());

/**
 * Caller's address for rate limits. Anyone can send their own X-Forwarded-For, and proxies append to it,
 * so only the entries added by our own proxies count: we read from the right. TRUSTED_PROXY_HOPS is the
 * number of proxies in front of the app that append an address (1 for a single load balancer).
 */
export function clientIp(req: Request): string {
  const chain = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const hops = Math.max(1, Math.min(5, Number(process.env.TRUSTED_PROXY_HOPS) || 1));
  return (chain[Math.max(0, chain.length - hops)] ?? "local").slice(0, 64);
}

/** Returns true when allowed. */
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t: number) => now - t < windowMs);
  if (list.length >= max) {
    hits.set(key, list);
    return false;
  }
  list.push(now);
  hits.set(key, list);
  // Memory guard. Secu28: drops the oldest keys instead of clearing all, which would reset everyone's limits (CWE-799).
  if (hits.size > 50_000) for (const k of [...hits.keys()].slice(0, 10_000)) if (k !== key) hits.delete(k);
  return true;
}
