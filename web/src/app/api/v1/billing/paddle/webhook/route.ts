import { handlePaddleEvent, verifyPaddleEvent } from "@/lib/server/billing/paddle";
import { ApiError, route } from "@/lib/server/http";

/** Paddle Billing notifications, verified with the Paddle-Signature HMAC over the raw body. */
export const POST = route(async (req) => {
  const raw = await req.text();
  if (raw.length > 1_000_000) throw new ApiError("payload_too_large", "Too large.");
  const event = await verifyPaddleEvent(raw, req.headers.get("paddle-signature"));
  const result = await handlePaddleEvent(event);
  return Response.json({ received: true, result });
});
