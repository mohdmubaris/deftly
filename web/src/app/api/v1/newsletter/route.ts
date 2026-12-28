import { z } from "zod";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { subscribe } from "@/lib/server/newsletter";
import { allow, clientIp } from "@/lib/server/rate-limit";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  source: z.string().regex(/^[a-z0-9-]{1,30}$/).default("footer"),
  /** Honeypot: hidden from people, filled in by bots. */
  website: z.string().max(200).optional(),
});

/** Public newsletter sign-up. Answers the same whether or not the address was already on the list. */
export const POST = route(async (req) => {
  if (!allow(`newsletter:${clientIp(req)}`, 5, 60_000)) throw new ApiError("rate_limited", "Too many attempts. Try again in a minute.");
  const body = parseWith(schema, await readJson(req, 2_000));
  if (!body.website) await subscribe(body.email, body.source);
  return Response.json({ ok: true });
});
