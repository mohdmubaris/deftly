import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type Stripe from "stripe";
import { beforeEach, describe, expect, it } from "vitest";
import { POSTS } from "@/content/blog";
import { LEGAL_PAGES, legal, operatorLine, seller, sellerRows, sellerText, siteLd } from "@/lib/legal";
import { billingPeriod, formatMoney } from "@/lib/receipt";
import { CONVERT_PAIRS } from "@/lib/seo/convert-pairs";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";
import { USE_CASES } from "@/lib/seo/use-cases";

const root = join(__dirname, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const LINE = "© 2026 Snapdeft · Operated by LAHMART ONLINE SELLER (Sole Establishment), Dubai, UAE · Dubai DET License No. 1622791";

describe("business identity", () => {
  it("shows the exact operator line, also in the apps", () => {
    expect(operatorLine).toBe(LINE);
    expect(operatorLine).not.toMatch(/powered by/i);
    expect(read("../android/app/src/main/res/values/legal.xml")).toContain(LINE);
    expect(read("../ios/Snapdeft/Logic/LegalInfo.swift")).toContain(LINE);
  });

  it("is written in one web file only", () => {
    const files = readdirSync(join(root, "src"), { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"));
    const hits = files.filter((f) => /LAHMART|1622791|THAYATT/.test(read(join("src", f))));
    expect(hits.map((f) => f.replace(/\\/g, "/"))).toEqual(["lib/legal.ts"]);
  });

  it("names seller, owner and license wherever something is sold", () => {
    const text = sellerRows().flat().join(" ");
    for (const v of [legal.businessName, legal.owner, "1622791", "Dubai"]) {
      expect(text).toContain(v);
      expect(sellerText).toContain(v);
    }
    const [org] = siteLd["@graph"] as { name: string; legalName?: string }[];
    expect(org).toMatchObject({ name: "Snapdeft", legalName: "LAHMART ONLINE SELLER" });
  });

  it("has a page for every policy", () => {
    for (const p of LEGAL_PAGES) expect(read(`src/app/(site)${p.href}/page.tsx`)).toContain("legal");
  });

  it("fits Stripe's limits for invoices and checkout", async () => {
    const { STRIPE_INVOICE_SETTINGS } = await import("@/lib/server/billing/stripe");
    expect(STRIPE_INVOICE_SETTINGS.custom_fields.length).toBeLessThanOrEqual(4);
    for (const f of STRIPE_INVOICE_SETTINGS.custom_fields) {
      expect(f.name.length).toBeLessThanOrEqual(40);
      expect(f.value.length).toBeLessThanOrEqual(140);
    }
    expect(sellerText.length).toBeLessThanOrEqual(1200);
  });
});

describe("receipts", () => {
  beforeEach(() => {
    delete (globalThis as { __snapdeftStore?: unknown }).__snapdeftStore;
  });

  it("reads amounts in the right unit", async () => {
    const { fromMinor } = await import("@/lib/server/billing/receipts");
    expect(fromMinor(1499, "usd", "stripe")).toBe(14.99);
    expect(fromMinor(1499, "jpy", "stripe")).toBe(1499);
    expect(fromMinor(14990, "kwd", "stripe")).toBe(14.99);
    expect(formatMoney(14.99, "USD")).toBe("USD 14.99");
    expect(formatMoney(null, "USD")).toBeNull();
  });

  it("builds one from a Stripe invoice, using the newest line's period", async () => {
    const { paymentFromStripeInvoice } = await import("@/lib/server/billing/receipts");
    const jan = Date.UTC(2027, 0, 1) / 1000;
    const feb = Date.UTC(2027, 1, 1) / 1000;
    const p = paymentFromStripeInvoice({
      id: "in_1", amount_paid: 199, currency: "usd", livemode: true, created: jan, status_transitions: { paid_at: jan },
      total_taxes: [{ amount: 9 }], lines: { data: [{ period: { start: jan - 86400, end: jan } }, { period: { start: jan, end: feb } }] },
    } as unknown as Stripe.Invoice);
    expect(p).toMatchObject({ transactionId: "in_1", amount: 1.99, tax: 0.09, currency: "USD", test: false });
    expect(billingPeriod({ interval: "month", ...p })).toBe("Monthly, 1 January 2027 to 1 February 2027");
  });

  it("saves each payment once, with the seller on it, for that person only", async () => {
    const { saveReceipt, receiptId } = await import("@/lib/server/billing/receipts");
    const { getStore } = await import("@/lib/server/store");
    const pay = { source: "stripe" as const, transactionId: "in_once", periodStart: null, periodEnd: null, amount: 1.99, tax: 0, currency: "USD", paidAt: "2027-01-01T00:00:00.000Z", test: true };
    await saveReceipt("anna", "snapdeft.plus.monthly", pay, 0);
    await saveReceipt("anna", "snapdeft.plus.monthly", { ...pay, amount: 5 }, 0);
    const mine = await getStore().listReceipts("anna");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ id: receiptId("stripe", "in_once"), item: "Snapdeft Plus", interval: "month", amount: 1.99, seller });
    expect(await getStore().listReceipts("ben")).toEqual([]);
    await getStore().deleteUserData("anna");
    expect(await getStore().listReceipts("anna")).toHaveLength(1); // accounting records are kept
  });
});

describe("audience pages", () => {
  it("only link to guides, converters and posts that exist", () => {
    const real = new Set([...HOW_TO_GUIDES.map((g) => `/how-to/${g.slug}`), ...CONVERT_PAIRS.map((c) => `/convert/${c.slug}`), ...POSTS.map((p) => `/blog/${p.slug}`)]);
    for (const u of USE_CASES) {
      for (const l of u.links) expect(real.has(l.href), l.href).toBe(true);
      expect(u.description.length, u.slug).toBeLessThanOrEqual(160);
    }
  });
});
