"use client";
import { ChevronRight, Printer } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DetailRows, SellerRows } from "@/components/legal/seller-details";
import { Logo } from "@/components/site/logo";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { useAuth } from "@/lib/client/auth";
import { getReceipt, listReceipts } from "@/lib/client/checkout";
import { DIGITAL_DELIVERY } from "@/lib/legal";
import { billingPeriod, formatDay, formatMoney, PAID_THROUGH, PROVIDER_NOTE, type PublicReceipt } from "@/lib/receipt";
import { site } from "@/lib/site";

const amountText = (r: PublicReceipt) => formatMoney(r.amount, r.currency) ?? `Shown on your ${PAID_THROUGH[r.source]} receipt`;

/** Account → payments, newest first. Hidden until there is one. */
export function ReceiptList() {
  const { getToken } = useAuth();
  const [items, setItems] = useState<PublicReceipt[]>([]);
  useEffect(() => {
    let alive = true;
    listReceipts(getToken)
      .then((r) => alive && setItems(r))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [getToken]);
  if (!items.length) return null;
  return (
    <div className="mt-5 border-t border-line pt-5" data-testid="receipts">
      <p className="text-sm font-medium text-ink">Receipts</p>
      <ul className="mt-2 divide-y divide-line">
        {items.map((r) => (
          <li key={r.id}>
            <Link href={`/account/receipt?id=${r.id}`} className="flex items-center gap-3 py-2.5 text-sm text-ink-2 transition-colors hover:text-ink">
              <span className="min-w-0 flex-1 truncate">
                {r.item} · {formatDay(r.paidAt)}
              </span>
              <span className="tabular">{formatMoney(r.amount, r.currency) ?? PAID_THROUGH[r.source]}</span>
              <ChevronRight className="h-4 w-4 text-ink-3 rtl:-scale-x-100" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReceiptDocument({ receipt: r }: { receipt: PublicReceipt }) {
  const note = PROVIDER_NOTE[r.source];
  return (
    <article className="card p-6 sm:p-10" data-receipt data-testid="receipt">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Logo />
        {r.test && <Badge tone="warning">Test payment</Badge>}
      </div>
      <h1 className="mt-8 text-[28px] font-medium tracking-[-0.02em] text-ink">Payment receipt</h1>
      <p className="tabular mt-3 text-[32px] font-medium leading-none tracking-[-0.02em] text-ink">{formatMoney(r.amount, r.currency) ?? r.item}</p>
      <DetailRows
        className="mt-8 border-t border-line"
        rows={[
          ["Product", r.item],
          ["Billing period", billingPeriod(r)],
          ["Amount paid", amountText(r)],
          ...(r.tax ? ([["Tax included", formatMoney(r.tax, r.currency)!]] as [string, string][]) : []),
          ["Currency", r.currency ?? "Set by the store"],
          ["Payment date", formatDay(r.paidAt)],
          ["Receipt number", r.id],
          ["Transaction ID", r.transactionId],
          ["Paid through", PAID_THROUGH[r.source]],
        ]}
      />
      <h2 className="mt-8 text-base font-medium text-ink">Sold by</h2>
      <SellerRows seller={r.seller} className="mt-2 border-t border-line" />
      <p className="mt-6 text-[13px] leading-5 text-ink-3">
        {DIGITAL_DELIVERY} {note ? `${note} ` : ""}Questions about this payment: {site.supportEmail}
      </p>
    </article>
  );
}

export function ReceiptView() {
  const id = useSearchParams().get("id") ?? "";
  const { user, loading, getToken } = useAuth();
  const [receipt, setReceipt] = useState<PublicReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    getReceipt(id, getToken)
      .then((r) => alive && setReceipt(r))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id, user, getToken]);

  if (!loading && !user)
    return (
      <div className="card p-6">
        <h1 className="text-lg font-medium text-ink">Sign in to see this receipt</h1>
        <ButtonLink href={`/sign-in?next=${encodeURIComponent(`/account/receipt?id=${id}`)}`} size="sm" className="mt-4">
          Sign in
        </ButtonLink>
      </div>
    );
  if (error)
    return (
      <div className="card p-6" data-testid="receipt-error">
        <h1 className="text-lg font-medium text-ink">Receipt not found</h1>
        <p className="mt-1 text-sm text-ink-2">{error}</p>
      </div>
    );
  if (!receipt) return <div className="skeleton h-96" />;
  return (
    <>
      <ReceiptDocument receipt={receipt} />
      <div className="mt-4 flex gap-2 print:hidden">
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" strokeWidth={1.75} /> Print or save as PDF
        </Button>
        <ButtonLink href="/account#subscription" size="sm" variant="secondary">
          Back to account
        </ButtonLink>
      </div>
    </>
  );
}
