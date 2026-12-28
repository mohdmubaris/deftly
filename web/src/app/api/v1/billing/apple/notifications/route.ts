import { z } from "zod";
import { handleAppleNotification } from "@/lib/server/billing/apple";
import { parseWith, readJson, route } from "@/lib/server/http";

const schema = z.object({ signedPayload: z.string().min(100).max(100_000) });

/** App Store Server Notifications V2. Trust comes from the signed payload's Apple certificate chain. */
export const POST = route(async (req) => {
  const body = parseWith(schema, await readJson(req, 200_000));
  const result = await handleAppleNotification(body.signedPayload);
  return Response.json({ received: true, result });
});
