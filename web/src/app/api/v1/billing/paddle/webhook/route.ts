import { handlePaddleEvent, verifyPaddleEvent } from "@/lib/server/billing/paddle";
import { readText, route } from "@/lib/server/http";

/** Paddle Billing notifications, verified with the Paddle-Signature HMAC over the raw body. */
export const POST = route(async (req) => {
  const raw = await readText(req, 1_000_000);
  const event = await verifyPaddleEvent(raw, req.headers.get("paddle-signature"));
  const result = await handlePaddleEvent(event);
  return Response.json({ received: true, result });
});
