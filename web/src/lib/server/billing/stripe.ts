import "server-only";
import Stripe from "stripe";
import { DIGITAL_DELIVERY, legal, licenseFull, sellerText } from "@/lib/legal";
import { ApiError } from "../http";
import { getSecret } from "../integrations";
import { getStore } from "../store";
import { activePrices, getBillingConfig, PRODUCT_IDS, SECRET_IDS, slotForPrice, slotToPlan, type BillingConfig } from "./config";
import { applySubscription, grantCreditPack, once, type SubscriptionState } from "./entitlements";
import { paymentFromStripeInvoice, paymentFromStripeSession, saveReceipt } from "./receipts";
import { recordRevenue } from "./revenue";

export async function stripeClient(mode: "test" | "live"): Promise<Stripe> {
  const key = await getSecret(SECRET_IDS.stripeSecret(mode));
  if (!key) throw new ApiError("provider_not_configured", "Payments aren't set up yet.");
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 20_000, appInfo: { name: "Snapdeft" } });
}

/** Subscription period end: item-level on current API versions, top-level on older ones. */
export function stripePeriodEnd(sub: Stripe.Subscription): Date | null {
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  const fromItems = sub.items?.data?.map((i) => i.current_period_end).filter((n): n is number => typeof n === "number") ?? [];
  const secs = fromItems.length ? Math.max(...fromItems) : legacy;
  return secs ? new Date(secs * 1000) : null;
}

const ACTIVE = new Set(["active", "trialing", "past_due"]);

/** Pure mapping from a Stripe subscription to our subscription state (null = not one of our prices). */
export function stateFromStripeSubscription(sub: Stripe.Subscription, cfg: BillingConfig): SubscriptionState | null {
  const priceId = sub.items?.data?.[0]?.price?.id;
  const plan = slotToPlan(slotForPrice(cfg, priceId));
  if (!plan) return null;
  return {
    plan: plan.plan,
    interval: plan.interval,
    source: "stripe",
    active: ACTIVE.has(sub.status),
    periodEnd: stripePeriodEnd(sub),
    productId: PRODUCT_IDS[`${plan.plan}.${plan.interval}`],
    autoRenew: !sub.cancel_at_period_end && !sub.cancel_at,
    customerId: typeof sub.customer === "string" ? sub.customer : sub.customer?.id,
    subscriptionId: sub.id,
    environment: sub.livemode ? "live" : "test",
  };
}

async function uidForSubscription(sub: Stripe.Subscription): Promise<string | null> {
  const fromMeta = sub.metadata?.uid;
  if (fromMeta) return fromMeta;
  const store = getStore();
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
  return (await store.getBillingLink(`stripe:sub:${sub.id}`)) ?? (customer ? await store.getBillingLink(`stripe:${customer}`) : null);
}

/** Seller details printed on every Stripe invoice and invoice PDF. */
export const STRIPE_INVOICE_SETTINGS = {
  custom_fields: [
    { name: "Seller", value: `${legal.businessName} (${legal.legalForm})` },
    { name: "Registered owner", value: legal.owner },
    { name: "License", value: licenseFull },
  ],
  footer: sellerText,
};

/** Invoices take their seller details from the customer, so the customer has to exist before checkout. */
async function stripeCustomer(stripe: Stripe, opts: { uid: string; email: string | null; cfg: BillingConfig }, known?: string): Promise<string> {
  const store = getStore();
  const key = `stripecus:${opts.cfg.mode}:${opts.uid}`;
  const id = known ?? (await store.getBillingLink(key));
  if (id) {
    try {
      const c = await stripe.customers.update(id, { invoice_settings: STRIPE_INVOICE_SETTINGS });
      return c.id;
    } catch (e) {
      // Deleted in Stripe, or made in the other mode: start a new one.
      if (!(e instanceof Stripe.errors.StripeInvalidRequestError && e.code === "resource_missing")) throw e;
    }
  }
  const c = await stripe.customers.create({ ...(opts.email ? { email: opts.email } : {}), metadata: { uid: opts.uid }, invoice_settings: STRIPE_INVOICE_SETTINGS });
  await store.putBillingLink(key, c.id);
  return c.id;
}

export async function createStripeCheckout(opts: { uid: string; email: string | null; slot: keyof typeof PRODUCT_IDS; origin: string; cfg: BillingConfig }) {
  const price = activePrices(opts.cfg)[opts.slot];
  if (!price) throw new ApiError("provider_not_configured", "This plan isn't on sale on the website yet.");
  const stripe = await stripeClient(opts.cfg.mode);
  const existing = await getStore().getPlan(opts.uid);
  const customer = await stripeCustomer(stripe, opts, existing?.source === "stripe" ? existing.customerId : undefined);
  const subscription = opts.slot !== "credits";
  const session = await stripe.checkout.sessions.create({
    mode: subscription ? "subscription" : "payment",
    line_items: [{ price, quantity: 1 }],
    automatic_tax: { enabled: true },
    client_reference_id: opts.uid,
    customer,
    customer_update: { address: "auto", name: "auto" },
    custom_text: { submit: { message: sellerText } },
    ...(subscription ? { subscription_data: { metadata: { uid: opts.uid } } } : { payment_intent_data: { metadata: { uid: opts.uid }, description: `Snapdeft AI credits (${opts.cfg.creditPack.credits}). ${DIGITAL_DELIVERY} Sold by ${legal.businessName}, ${licenseFull}` } }),
    metadata: { uid: opts.uid, slot: opts.slot },
    billing_address_collection: "auto",
    allow_promotion_codes: true,
    success_url: `${opts.origin}/account?checkout=success#subscription`,
    cancel_url: `${opts.origin}/pricing?checkout=cancelled`,
  });
  if (!session.url) throw new ApiError("provider_error", "Checkout couldn't be opened. Please try again.");
  return { url: session.url };
}

export async function stripePortal(customerId: string, origin: string, cfg: BillingConfig) {
  const stripe = await stripeClient(cfg.mode);
  const s = await stripe.billingPortal.sessions.create({ customer: customerId, return_url: `${origin}/account#subscription` });
  return { url: s.url };
}

/** Verifies the signature against the raw body with the current mode's secret (and the other mode's, if set). */
export async function verifyStripeEvent(raw: string, signature: string | null): Promise<Stripe.Event> {
  if (!signature) throw new ApiError("unauthorized", "Missing Stripe-Signature.");
  const secrets = (await Promise.all([getSecret(SECRET_IDS.stripeWebhook("live")), getSecret(SECRET_IDS.stripeWebhook("test"))])).filter((s): s is string => Boolean(s));
  if (!secrets.length) throw new ApiError("provider_not_configured", "Stripe webhook secret isn't set.");
  for (const secret of secrets) {
    try {
      return Stripe.webhooks.constructEvent(raw, signature, secret, 300);
    } catch {
      /* try the next secret */
    }
  }
  throw new ApiError("unauthorized", "Invalid Stripe signature.");
}

export async function handleStripeEvent(event: Stripe.Event): Promise<"processed" | "duplicate" | "ignored"> {
  const handled = ["checkout.session.completed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid"];
  if (!handled.includes(event.type)) return "ignored";
  return once(`stripe:${event.id}`, async () => {
    const cfg = await getBillingConfig();
    // Secu28: once live, a test-mode purchase must never grant a real plan (CWE-840).
    if (event.livemode !== (cfg.mode === "live")) return;
    const stripe = await stripeClient(event.livemode ? "live" : "test");
    const syncSubscription = async (subId: string, uidHint?: string | null) => {
      const sub = await stripe.subscriptions.retrieve(subId);
      const state = stateFromStripeSubscription(sub, cfg);
      const uid = uidHint ?? (await uidForSubscription(sub));
      if (state && uid) await applySubscription(uid, state, cfg.graceDays);
      return { state, uid };
    };
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        const uid = s.client_reference_id ?? s.metadata?.uid ?? null;
        if (!uid) return;
        const customer = typeof s.customer === "string" ? s.customer : s.customer?.id;
        if (customer) await getStore().putBillingLink(`stripe:${customer}`, uid);
        if (s.mode === "subscription" && s.subscription) await syncSubscription(typeof s.subscription === "string" ? s.subscription : s.subscription.id, uid);
        if (s.mode === "payment" && s.payment_status === "paid" && s.metadata?.slot === "credits") {
          await grantCreditPack(uid, cfg.creditPack.credits, `stripe:${s.id}`, "stripe");
          await recordRevenue("stripe", PRODUCT_IDS.credits, s.id);
          await saveReceipt(uid, PRODUCT_IDS.credits, paymentFromStripeSession(s), cfg.creditPack.credits);
        }
        return;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        // Re-read the subscription so out-of-order deliveries can't apply stale state.
        await syncSubscription(event.data.object.id);
        return;
      }
      case "invoice.paid": {
        const inv = event.data.object;
        const sub = inv.parent?.subscription_details?.subscription ?? (inv as unknown as { subscription?: string | { id: string } }).subscription;
        if (!sub) return;
        const { state, uid } = await syncSubscription(typeof sub === "string" ? sub : sub.id);
        if (state && inv.amount_paid > 0 && inv.id) {
          await recordRevenue("stripe", state.productId, inv.id);
          if (uid) await saveReceipt(uid, state.productId, paymentFromStripeInvoice(inv), 0);
        }
        return;
      }
    }
  });
}
