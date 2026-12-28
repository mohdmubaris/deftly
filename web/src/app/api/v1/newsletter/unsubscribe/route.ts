import { z } from "zod";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { unsubscribe } from "@/lib/server/newsletter";
import { allow, clientIp } from "@/lib/server/rate-limit";

const schema = z.object({ id: z.string().regex(/^[0-9a-f]{32}$/), token: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/) });

/** POST only, so link scanners in mail apps can't unsubscribe people by opening the link. */
export const POST = route(async (req) => {
  if (!allow(`unsubscribe:${clientIp(req)}`, 20, 60_000)) throw new ApiError("rate_limited", "Too many attempts. Try again in a minute.");
  const { id, token } = parseWith(schema, await readJson(req, 2_000));
  await unsubscribe(id, token);
  return Response.json({ ok: true });
});
