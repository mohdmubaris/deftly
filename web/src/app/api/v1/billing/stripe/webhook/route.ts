import { handleStripeEvent, verifyStripeEvent } from "@/lib/server/billing/stripe";
import { ApiError, route } from "@/lib/server/http";

/** Stripe webhooks. The signature is checked against the raw body; events are processed once. */
export const POST = route(async (req) => {
  const raw = await req.text();
  if (raw.length > 1_000_000) throw new ApiError("payload_too_large", "Too large.");
  const event = await verifyStripeEvent(raw, req.headers.get("stripe-signature"));
  const result = await handleStripeEvent(event);
  return Response.json({ received: true, result });
});
