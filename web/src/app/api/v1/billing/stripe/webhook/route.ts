import { handleStripeEvent, verifyStripeEvent } from "@/lib/server/billing/stripe";
import { readText, route } from "@/lib/server/http";

/** Stripe webhooks. The signature is checked against the raw body; events are processed once. */
export const POST = route(async (req) => {
  const raw = await readText(req, 1_000_000);
  const event = await verifyStripeEvent(raw, req.headers.get("stripe-signature"));
  const result = await handleStripeEvent(event);
  return Response.json({ received: true, result });
});
