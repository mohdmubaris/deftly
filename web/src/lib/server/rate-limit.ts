import "server-only";
import { BlockList, isIP } from "node:net";

/**
 * Small per-instance sliding-window limiter for public endpoints (passkey sign-in).
 * Per instance only — put Cloud Armor / App Hosting rate limits in front for global limits.
 */
const g = globalThis as unknown as { __snapdeftRate?: Map<string, number[]> };
const hits = (g.__snapdeftRate ??= new Map());

/** Google's own front-end proxies. Not rentable by Google Cloud customers, so callers can't pose as one. */
const googleProxies = new BlockList();
const GOOGLE_V4 = [
  ["64.233.160.0", 19], ["66.102.0.0", 20], ["66.249.64.0", 19], ["72.14.192.0", 18], ["74.125.0.0", 16], ["108.177.0.0", 17], ["142.250.0.0", 15],
  ["172.217.0.0", 16], ["172.253.0.0", 16], ["173.194.0.0", 16], ["192.178.0.0", 15], ["209.85.128.0", 17], ["216.58.192.0", 19], ["216.239.32.0", 19],
] as const;
for (const [net, bits] of GOOGLE_V4) googleProxies.addSubnet(net, bits, "ipv4");
googleProxies.addSubnet("2001:4860::", 32, "ipv6");
const isGoogleProxy = (ip: string) => {
  const v = isIP(ip);
  return v !== 0 && googleProxies.check(ip, v === 6 ? "ipv6" : "ipv4");
};

/**
 * Caller's address for rate limits. Anyone can send their own X-Forwarded-For, and proxies append to it,
 * so only the entries added by our own proxies count: we read from the right. TRUSTED_PROXY_HOPS is the
 * number of proxies in front of the app that append an address (1 for a single load balancer).
 * Visits through Firebase Hosting (snapdeft.web.app) arrive with one extra hop, a Google proxy: skip only that one.
 */
export function clientIp(req: Request): string {
  const chain = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const hops = Math.max(1, Math.min(5, Number(process.env.TRUSTED_PROXY_HOPS) || 1));
  let i = Math.max(0, chain.length - hops);
  if (i > 0 && isGoogleProxy(chain[i])) i--;
  return (chain[i] ?? "local").slice(0, 64);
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
