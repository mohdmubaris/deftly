import "server-only";

/**
 * Small per-instance sliding-window limiter for public endpoints (passkey sign-in).
 * Per instance only — put Cloud Armor / App Hosting rate limits in front for global limits.
 */
const g = globalThis as unknown as { __deftlyRate?: Map<string, number[]> };
const hits = (g.__deftlyRate ??= new Map());

export function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  return (xf ? xf.split(",")[0] : req.headers.get("x-real-ip") ?? "local").trim().slice(0, 64);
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
  if (hits.size > 50_000) hits.clear(); // memory guard
  return true;
}
