"use client";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { SellerNote } from "@/components/legal/seller-details";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/lib/client/auth";
import { billingStatus, openBillingPortal, startCheckout, type BillingStatus } from "@/lib/client/checkout";
import { useConfig } from "@/lib/client/config";
import { ReceiptList } from "./receipts";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const SOURCE = { admin: "Given by the Snapdeft team", appstore: "Paid through the App Store", play: "Paid through Google Play", stripe: "Paid on the website", paddle: "Paid on the website" } as const;

export interface Credits {
  used: number;
  limit: number | null;
}

/** Account → Plan and credits: current plan, AI credits, renewal date and where to change it. */
export function SubscriptionSection({ credits }: { credits: Credits | null }) {
  const { getToken } = useAuth();
  const { config } = useConfig();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      billingStatus(getToken)
        .then((s) => (setStatus(s), setFailed(false), s))
        .catch(() => (setFailed(true), null)),
    [getToken],
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;
    const returned = new URLSearchParams(window.location.search).get("checkout") === "success";
    if (returned) {
      toast.success("Payment received", { description: "Your plan updates as soon as the payment provider confirms it." });
      window.history.replaceState(null, "", "/account#subscription");
    }
    // The provider's confirmation can land a few seconds after the redirect: check again a few times.
    const poll = (left: number) =>
      void load().then((s) => {
        if (alive && returned && left > 0 && (!s?.subscription || s.subscription.plan === "free")) timer = setTimeout(() => poll(left - 1), 3000);
      });
    poll(5);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <p className="text-sm text-ink-2">Your plan couldn&apos;t be loaded. Refresh the page to try again.</p>;
  if (!status?.subscription) return <div className="skeleton h-28" />;
  const sub = status.subscription;
  const paid = sub.plan !== "free";
  const name = sub.plan === "free" ? "Free" : config.plans[sub.plan].name;
  const pack = status.billing.creditPack;

  return (
    <div data-testid="subscription">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xl font-medium text-ink">{name}</p>
          <p className="mt-0.5 text-sm text-ink-2">
            {sub.source ? SOURCE[sub.source] : "Every on-device tool, with free AI credits each day"}
            {sub.renewsAt ? ` · ${sub.autoRenew === false ? "ends" : sub.source === "admin" ? "until" : "renews"} ${day(sub.renewsAt)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(sub.manage.kind === "portal" || sub.manage.url) && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => openBillingPortal(getToken))} data-testid="manage-billing">
              Manage or cancel
            </Button>
          )}
          {!paid && (
            <ButtonLink href="/pricing" size="sm">
              See plans
            </ButtonLink>
          )}
        </div>
      </div>
      {credits && (
        <div className="mt-5 border-t border-line pt-5">
          <p className="flex items-center justify-between text-sm text-ink">
            <span>AI credits used {paid ? "this month" : "today"}</span>
            <span className="tabular font-mono" data-testid="ai-usage">
              {credits.used} / {credits.limit ?? "unlimited"}
            </span>
          </p>
          {credits.limit ? <Progress className="mt-2" value={Math.min(1, credits.used / credits.limit)} label="AI credits used" /> : null}
          <p className="mt-2 text-xs text-ink-3">
            {credits.limit === null ? "Dashboard admins aren't limited" : paid ? "Refills on the 1st of each month (UTC)" : "Resets every day at midnight UTC"}
            {sub.bonusCredits > 0 ? ` · ${sub.bonusCredits} extra credits that don't expire` : ""}
          </p>
        </div>
      )}
      {status.billing.webCheckout && pack.enabled && (
        <Button size="sm" variant="secondary" className="mt-4" disabled={busy} onClick={() => run(() => startCheckout({ product: "credits" }, getToken))}>
          Add {pack.credits} credits for {new Intl.NumberFormat("en", { style: "currency", currency: config.plans.currency }).format(pack.price)}
        </Button>
      )}
      <ReceiptList />
      {(paid || status.billing.webCheckout) && <SellerNote className="mt-5 border-t border-line pt-5" />}
    </div>
  );
}
