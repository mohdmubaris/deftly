import { requireUser } from "@/lib/server/auth";
import { publicBilling, subscriptionFor } from "@/lib/server/billing/service";
import { route } from "@/lib/server/http";
import { getSettings } from "@/lib/server/settings";

/**
 * Public: is web checkout available, plus the credit pack. With a sign-in token it also returns the
 * user's subscription (plan, renewal date, how to manage it, bonus credits, appAccountToken).
 */
export const GET = route(async (req) => {
  const settings = await getSettings();
  const billing = await publicBilling(settings.plans.purchasesEnabled);
  if (!req.headers.get("authorization")) return Response.json({ billing, subscription: null });
  const user = await requireUser(req);
  return Response.json({ billing, subscription: await subscriptionFor(user.uid) });
});
