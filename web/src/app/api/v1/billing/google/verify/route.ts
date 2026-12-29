import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { verifyPlayPurchase } from "@/lib/server/billing/google";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { allow } from "@/lib/server/rate-limit";

const schema = z.object({ productId: z.string().regex(/^snapdeft\.[a-z0-9.]{3,60}$/), purchaseToken: z.string().min(10).max(2000).regex(/^[\w.:-]+$/) }).strict();

/** Android app: send the purchase after Play Billing confirms it (obfuscatedAccountId from /billing/status). */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  if (!allow(`play-verify:${user.uid}`, 20, 60_000)) throw new ApiError("rate_limited", "Too many attempts.");
  const body = parseWith(schema, await readJson(req, 5_000));
  return Response.json(await verifyPlayPurchase(user.uid, body.productId, body.purchaseToken));
});
