import { requireUser } from "@/lib/server/auth";
import { getBillingConfig } from "@/lib/server/billing/config";
import { paddlePortal } from "@/lib/server/billing/paddle";
import { returnOrigin, subscriptionFor } from "@/lib/server/billing/service";
import { stripePortal } from "@/lib/server/billing/stripe";
import { ApiError, route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

/** Where to manage the subscription: Stripe/Paddle customer portal, or the App Store / Play page. */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  const rec = await getStore().getPlan(user.uid);
  if (rec?.source === "stripe" && rec.customerId) return Response.json(await stripePortal(rec.customerId, returnOrigin(req), await getBillingConfig()));
  if (rec?.source === "paddle" && rec.customerId) return Response.json(await paddlePortal(rec.customerId, rec.subscriptionId, await getBillingConfig()));
  const sub = await subscriptionFor(user.uid);
  if (sub.manage.url) return Response.json({ url: sub.manage.url });
  throw new ApiError("not_found", "There's no paid subscription to manage on this account.");
});
