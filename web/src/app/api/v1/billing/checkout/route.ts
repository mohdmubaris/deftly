import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { getBillingConfig, webCheckoutReady } from "@/lib/server/billing/config";
import { createPaddleCheckout } from "@/lib/server/billing/paddle";
import { returnOrigin } from "@/lib/server/billing/service";
import { createStripeCheckout } from "@/lib/server/billing/stripe";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { allow } from "@/lib/server/rate-limit";
import { getSettings } from "@/lib/server/settings";

const schema = z.union([
  z.object({ plan: z.enum(["plus", "pro"]), interval: z.enum(["month", "year"]) }).strict(),
  z.object({ product: z.literal("credits") }).strict(),
]);

/** Starts a web checkout: Stripe Checkout URL, or a Paddle transaction for Paddle.js. */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  if (!allow(`checkout:${user.uid}`, 10, 60_000)) throw new ApiError("rate_limited", "Too many attempts. Try again in a minute.");
  const body = parseWith(schema, await readJson(req, 2_000));
  const [settings, cfg] = await Promise.all([getSettings(), getBillingConfig()]);
  if (!settings.plans.purchasesEnabled || !(await webCheckoutReady(cfg))) throw new ApiError("provider_not_configured", "Plans aren't on sale on the website yet.");
  if ("product" in body && !cfg.creditPack.enabled) throw new ApiError("provider_not_configured", "Credit packs aren't on sale yet.");
  const slot = "product" in body ? ("credits" as const) : (`${body.plan}.${body.interval}` as const);
  if (cfg.gateway === "stripe") {
    const r = await createStripeCheckout({ uid: user.uid, email: user.email, slot, origin: returnOrigin(req), cfg });
    return Response.json({ gateway: "stripe", url: r.url });
  }
  const r = await createPaddleCheckout({ uid: user.uid, slot, cfg });
  return Response.json({ gateway: "paddle", ...r, successUrl: `${returnOrigin(req)}/account?checkout=success#subscription` });
});
