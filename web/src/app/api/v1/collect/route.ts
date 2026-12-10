import { after } from "next/server";
import { collectSchema, countersFor, deltaFor } from "@/lib/server/analytics/aggregate";
import { enqueue, flushSoon, hashSession } from "@/lib/server/analytics/collector";
import { countryFrom, isBot, parseUserAgent } from "@/lib/server/analytics/ua";
import { ApiError, parseWith, route } from "@/lib/server/http";
import { allow, clientIp } from "@/lib/server/rate-limit";

/**
 * Anonymous, cookieless usage statistics (website + apps). Always answers 204 for accepted or
 * ignored (bot) traffic. Stores counters only: no IP address, user id, email or raw event.
 */
export const POST = route(async (req) => {
  // The IP is used in memory for rate limiting only and never stored.
  if (!allow(`collect:${clientIp(req)}`, 120, 60_000)) throw new ApiError("rate_limited", "Too many events.");
  const text = await req.text();
  if (text.length > 8_000) throw new ApiError("payload_too_large", "Too many events in one request.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ApiError("invalid_request", "Body must be valid JSON.");
  }
  const body = parseWith(collectSchema, raw);
  const ua = req.headers.get("user-agent");
  if (isBot(ua)) return new Response(null, { status: 204 });

  const now = new Date();
  const counters = countersFor(body.events, { country: countryFrom(req.headers), ua: parseUserAgent(ua ?? ""), platform: body.platform });
  enqueue(deltaFor(counters, hashSession(body.sid, now), now));
  try {
    after(() => flushSoon());
  } catch {
    void flushSoon(); // outside a Next request scope (unit tests)
  }
  return new Response(null, { status: 204 });
});
