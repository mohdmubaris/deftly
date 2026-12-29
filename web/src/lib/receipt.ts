import type { Seller } from "./legal";

export type ReceiptSource = "stripe" | "paddle" | "appstore" | "play";

/** One confirmed payment. Holds no name, email or card details. */
export interface ReceiptRecord {
  /** Receipt number, e.g. SNP-3F9A21C07B4E. */
  id: string;
  uid: string;
  source: ReceiptSource;
  /** The payment provider's own reference. */
  transactionId: string;
  /** e.g. "Snapdeft Plus" or "Snapdeft AI credits (100)". */
  item: string;
  interval: "month" | "year" | null;
  periodStart: string | null;
  periodEnd: string | null;
  /** Total paid in the currency's main unit, tax included. Null when the store doesn't tell us. */
  amount: number | null;
  tax: number | null;
  currency: string | null;
  paidAt: string;
  test: boolean;
  seller: Seller;
}
export type PublicReceipt = Omit<ReceiptRecord, "uid">;

export const PAID_THROUGH: Record<ReceiptSource, string> = { stripe: "Stripe", paddle: "Paddle", appstore: "Apple App Store", play: "Google Play" };
export const PROVIDER_NOTE: Record<ReceiptSource, string | null> = {
  stripe: null,
  paddle: "Paddle processed this order as merchant of record and issues the tax invoice for it.",
  appstore: "Apple collected this payment and emails its own receipt, including any tax.",
  play: "Google collected this payment and emails its own receipt, including any tax.",
};

export function formatMoney(amount: number | null, currency: string | null): string | null {
  if (amount === null || !currency) return null;
  // currencyDisplay "code": "USD 14.99" can't be mistaken for another dollar.
  return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "code" }).format(amount).replace(/\u00a0/g, " ");
}
export const formatDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export function billingPeriod(r: Pick<ReceiptRecord, "interval" | "periodStart" | "periodEnd">): string {
  if (!r.interval) return "One-off purchase";
  const kind = r.interval === "year" ? "Yearly" : "Monthly";
  if (r.periodStart && r.periodEnd) return `${kind}, ${formatDay(r.periodStart)} to ${formatDay(r.periodEnd)}`;
  return r.periodEnd ? `${kind}, until ${formatDay(r.periodEnd)}` : kind;
}
