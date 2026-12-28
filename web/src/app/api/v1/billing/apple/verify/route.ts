import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { verifyApplePurchase } from "@/lib/server/billing/apple";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { allow } from "@/lib/server/rate-limit";

const jws = z.string().min(100).max(20_000).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
const schema = z.object({ signedTransaction: jws, signedRenewalInfo: jws.optional() }).strict();

/** iOS app: send Transaction.jwsRepresentation after purchase/restore (appAccountToken from /billing/status). */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  if (!allow(`apple-verify:${user.uid}`, 20, 60_000)) throw new ApiError("rate_limited", "Too many attempts.");
  const body = parseWith(schema, await readJson(req, 50_000));
  return Response.json(await verifyApplePurchase(user.uid, body.signedTransaction, body.signedRenewalInfo));
});
