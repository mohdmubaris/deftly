"use client";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import type { PlanId } from "@/lib/config-schema";
import { useAuth } from "@/lib/client/auth";
import { billingStatus, startCheckout } from "@/lib/client/checkout";
import { useConfig } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";
import { SellerNote } from "@/components/legal/seller-details";
import { Sparkle } from "./ai-badge";

const money = (n: number, currency: string) => new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);

/** Pricing cards. Prices and credits come from the dashboard (config.plans). */
export function Plans({ compact }: { compact?: boolean }) {
  const { config } = useConfig();
  const { user, getToken } = useAuth();
  const router = useRouter();
  const [yearly, setYearly] = useState(true);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [current, setCurrent] = useState<PlanId | null>(null);
  const [webCheckout, setWebCheckout] = useState(false);
  const p = config.plans;
  const cur = p.currency;

  useEffect(() => {
    let alive = true;
    billingStatus(user ? getToken : undefined)
      .then((s) => {
        if (!alive) return;
        setWebCheckout(s.billing.webCheckout);
        setCurrent(s.subscription?.plan ?? null);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [user, getToken]);

  const upgrade = async (id: Exclude<PlanId, "free">) => {
    if (!p.purchasesEnabled) {
      toast(`${p[id].name} is coming soon`, { description: "Plans launch with the iPhone and Android apps. Everything on your device stays free meanwhile." });
      return;
    }
    if (webCheckout) {
      if (!user) return router.push("/sign-in?next=/pricing");
      setBusy(id);
      try {
        await startCheckout({ plan: id, interval: yearly ? "year" : "month" }, getToken);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setBusy(null);
      }
      return;
    }
    toast(`Get ${p[id].name} in the Snapdeft app`, { description: "Subscriptions are handled by the App Store and Google Play, so you can manage or cancel them there." });
  };

  const cards = [
    {
      id: "free" as const,
      name: "Free",
      tagline: "Everything you need, forever",
      price: money(0, cur),
      sub: "no card needed",
      perks: p.freePerks,
      tone: "bg-surface border border-line",
    },
    ...(["plus", "pro"] as const).map((id) => {
      const plan = p[id];
      const perMonth = yearly ? plan.yearly / 12 : plan.monthly;
      const save = Math.round((1 - plan.yearly / (plan.monthly * 12)) * 100);
      return {
        id,
        name: plan.name,
        tagline: plan.tagline,
        price: money(Math.floor(perMonth * 100) / 100, cur),
        sub: yearly ? `per month · ${money(plan.yearly, cur)} a year${save > 0 ? ` (save ${save}%)` : ""}` : "per month",
        perks: plan.perks,
        tone: id === "plus" ? "bg-surface border border-accent" : "bg-surface border border-line",
      };
    }),
  ];

  return (
    <div>
      <div className="mb-6 flex w-fit items-center gap-0.5 rounded-[14px] border border-line bg-surface-2 p-0.5" role="group" aria-label="Billing period">
        {[
          { v: false, l: "Monthly" },
          { v: true, l: "Yearly" },
        ].map((o) => (
          <button
            key={o.l}
            type="button"
            aria-pressed={yearly === o.v}
            onClick={() => setYearly(o.v)}
            className={cn("rounded-[12px] px-3 py-1.5 text-sm transition-colors", yearly === o.v ? "bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)]" : "text-ink-2 hover:text-ink")}
          >
            {o.l}
          </button>
        ))}
      </div>
      <div className={cn("grid gap-4", compact ? "md:grid-cols-3" : "lg:grid-cols-3")} data-testid="plans">
        {cards.map((c) => (
          <div
            key={c.id}
            data-testid={`plan-${c.id}`}
            className={cn("relative flex flex-col rounded-[24px] p-6", c.tone)}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-medium text-ink">{c.name}</h3>
              {c.id === "plus" && <span className="text-xs text-accent">Good for most people</span>}
            </div>
            <p className="mt-1 text-sm text-ink-2">{c.tagline}</p>
            <p className="tabular mt-6 text-[32px] font-medium leading-none tracking-[-0.02em] text-ink">{c.price}</p>
            <p className="mt-2 text-[13px] text-ink-3">{c.sub}</p>
            <ul className="mt-6 space-y-2.5 border-t border-line pt-6 text-sm text-ink-2">
              {c.perks.map((perk) => {
                const ai = /ai|credit/i.test(perk);
                return (
                  <li key={perk} className="flex gap-2">
                    {ai ? <Sparkle className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} />}
                    <span>{perk}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-auto pt-6">
              {c.id === "free" ? (
                <ButtonLink href={user ? "/tools" : "/sign-up"} variant="secondary" className="w-full justify-center">
                  {user ? "Open the tools" : "Start free"}
                </ButtonLink>
              ) : (
                current === c.id || (current === "pro" && c.id === "plus") ? (
                <ButtonLink href="/account#subscription" variant="secondary" className="w-full justify-center">
                  {current === c.id ? "Your plan" : "Included in your plan"}
                </ButtonLink>
              ) : (
                <Button className="w-full justify-center" variant={c.id === "plus" ? "primary" : "secondary"} disabled={busy !== null} onClick={() => void upgrade(c.id)} data-testid={`upgrade-${c.id}`}>
                  {busy === c.id ? "Opening checkout" : p.purchasesEnabled ? `Get ${c.name}` : "Coming soon"}
                </Button>
                )
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 max-w-3xl text-[13px] leading-5 text-ink-3">
        Most AI jobs use 1 credit: a board, a to-do list, a summary, a scanned page or a question about a PDF of up to about 25 pages. Transcription uses {config.credits.transcribeMinute} credits a minute, an AI background picture {config.credits.background} and an AI cutout {config.credits.cutout}. If the AI fails, you get the credits back. Everything else is free and unlimited.
      </p>
      {!compact && <SellerNote className="mt-3 max-w-3xl" />}
    </div>
  );
}
