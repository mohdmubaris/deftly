import "server-only";
import { createHash } from "node:crypto";
import type Stripe from "stripe";
import { seller } from "@/lib/legal";
import type { ReceiptRecord } from "@/lib/receipt";
import { getSettings } from "../settings";
import { getStore } from "../store";
import { planForProduct } from "./config";

export type Payment = Pick<ReceiptRecord, "source" | "transactionId" | "periodStart" | "periodEnd" | "amount" | "tax" | "currency" | "paidAt" | "test">;

/** Currencies Stripe charges in hundredths although they have no decimals in everyday use. */
const STRIPE_TWO_DECIMALS = new Set(["ISK", "UGX"]);
/** 1499 → 14.99 for USD, 1499 → 1499 for JPY, 1499 → 1.499 for KWD. */
export function fromMinor(minor: number, currency: string, source?: "stripe"): number {
  const code = currency.toUpperCase();
  const digits = source === "stripe" && STRIPE_TWO_DECIMALS.has(code) ? 2 : (new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2);
  return minor / 10 ** digits;
}

const iso = (secs: number | null | undefined) => (secs ? new Date(secs * 1000).toISOString() : null);

export function paymentFromStripeInvoice(inv: Stripe.Invoice): Payment {
  // An upgrade also lists credits for the old plan: the period that ends last is the one just bought.
  const line = [...(inv.lines?.data ?? [])].sort((a, b) => b.period.end - a.period.end)[0];
  const tax = (inv.total_taxes ?? []).reduce((n, t) => n + t.amount, 0);
  return {
    source: "stripe",
    transactionId: inv.id ?? "",
    periodStart: iso(line?.period.start),
    periodEnd: iso(line?.period.end),
    amount: fromMinor(inv.amount_paid, inv.currency, "stripe"),
    tax: fromMinor(tax, inv.currency, "stripe"),
    currency: inv.currency.toUpperCase(),
    paidAt: iso(inv.status_transitions?.paid_at ?? inv.created)!,
    test: !inv.livemode,
  };
}

export function paymentFromStripeSession(s: Stripe.Checkout.Session): Payment {
  const currency = s.currency ?? "usd";
  return {
    source: "stripe",
    transactionId: (typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id) ?? s.id,
    periodStart: null,
    periodEnd: null,
    amount: fromMinor(s.amount_total ?? 0, currency, "stripe"),
    tax: fromMinor(s.total_details?.amount_tax ?? 0, currency, "stripe"),
    currency: currency.toUpperCase(),
    paidAt: iso(s.created)!,
    test: !s.livemode,
  };
}

export interface PaddleTransaction {
  id: string;
  customer_id?: string;
  custom_data?: Record<string, unknown> | null;
  items?: { price?: { id: string } }[];
  currency_code?: string;
  billed_at?: string | null;
  billing_period?: { starts_at: string; ends_at: string } | null;
  details?: { totals?: { grand_total?: string; tax?: string } };
}

export function paymentFromPaddle(txn: PaddleTransaction, occurredAt: string, mode: "test" | "live"): Payment {
  const t = txn.details?.totals;
  const money = (v?: string) => (v && txn.currency_code ? fromMinor(Number(v), txn.currency_code) : null);
  const paid = Date.parse(txn.billed_at || occurredAt);
  return {
    source: "paddle",
    transactionId: txn.id,
    periodStart: txn.billing_period?.starts_at ?? null,
    periodEnd: txn.billing_period?.ends_at ?? null,
    amount: money(t?.grand_total),
    tax: money(t?.tax),
    currency: txn.currency_code ?? null,
    paidAt: new Date(Number.isNaN(paid) ? Date.now() : paid).toISOString(),
    test: mode === "test",
  };
}

export const receiptId = (source: string, transactionId: string) => `SNP-${createHash("sha256").update(`${source}:${transactionId}`).digest("hex").slice(0, 12).toUpperCase()}`;

/** Saves a receipt for a confirmed payment. The first save wins, so repeated notifications change nothing. */
export async function saveReceipt(uid: string, productId: string, p: Payment, credits: number): Promise<void> {
  const plan = planForProduct(productId);
  const { plans } = await getSettings();
  await getStore().addReceipt({
    ...p,
    id: receiptId(p.source, p.transactionId),
    uid,
    item: plan ? `Snapdeft ${plans[plan.plan].name}` : `Snapdeft AI credits (${credits})`,
    interval: plan?.interval ?? null,
    seller,
  });
}

/** App purchases: a receipt that can't be saved must not make a completed purchase look failed. */
export const trySaveReceipt = (...args: Parameters<typeof saveReceipt>) => saveReceipt(...args).catch((e) => console.error("[snapdeft] receipt not saved", e instanceof Error ? e.message : e));
