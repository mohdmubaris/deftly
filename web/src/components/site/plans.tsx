"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import type { PlanId } from "@/lib/config-schema";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";
import { Sparkle } from "./ai-badge";
import { Emoji3D } from "./emoji3d";

const money = (n: number, currency: string) => new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);

/** Pricing cards. Prices and credits come from the dashboard (config.plans). */
export function Plans({ compact }: { compact?: boolean }) {
  const { config } = useConfig();
  const { user } = useAuth();
  const [yearly, setYearly] = useState(true);
  const p = config.plans;
  const cur = p.currency;

  const upgrade = (id: Exclude<PlanId, "free">) => {
    if (!p.purchasesEnabled) {
      toast(`${p[id].name} is coming soon 🎁`, { description: "Plans launch with the iPhone and Android apps. Everything on your device stays free meanwhile." });
      return;
    }
    toast(`Get ${p[id].name} in the Deftly app`, { description: "Subscriptions are handled by the App Store and Google Play, so you can manage or cancel them there." });
  };

  const cards = [
    {
      id: "free" as const,
      name: "Free",
      tagline: "Everything you need, forever",
      price: money(0, cur),
      sub: "no card needed",
      perks: p.freePerks,
      emoji: "cool" as const,
      tone: "bg-surface",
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
        emoji: id === "plus" ? ("gem" as const) : ("crown" as const),
        tone: id === "plus" ? "bg-[var(--p-scanner)]" : "bg-[#0b0b0c] text-white",
      };
    }),
  ];

  return (
    <div>
      <div className="mx-auto mb-8 flex w-fit items-center gap-1 rounded-full bg-surface-2 p-1" role="group" aria-label="Billing period">
        {[
          { v: false, l: "Monthly" },
          { v: true, l: "Yearly · 2 months free+" },
        ].map((o) => (
          <button
            key={o.l}
            type="button"
            aria-pressed={yearly === o.v}
            onClick={() => setYearly(o.v)}
            className={cn("rounded-full px-4 py-2 text-sm font-semibold transition", yearly === o.v ? "bg-surface text-ink shadow-sm" : "text-ink-2")}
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
            className={cn("relative flex flex-col rounded-[28px] p-6 ring-1 ring-line", c.tone, c.id === "plus" && "ring-2 ring-accent text-p-ink")}
          >
            {c.id === "plus" && <span className="bg-grad absolute -top-3 start-6 rounded-full px-3 py-1 text-xs font-bold text-white">Most popular</span>}
            <Emoji3D name={c.emoji} size={72} motion="bob" className="absolute -top-6 end-5" />
            <h3 className="text-2xl font-extrabold tracking-tight">{c.name}</h3>
            <p className="mt-1 text-sm opacity-75">{c.tagline}</p>
            <p className="mt-5 flex items-baseline gap-1.5">
              <span className="text-4xl font-extrabold tracking-tight">{c.price}</span>
            </p>
            <p className="text-sm opacity-70">{c.sub}</p>
            <ul className="mt-5 space-y-2.5 text-[15px]">
              {c.perks.map((perk) => {
                const ai = /ai|credit/i.test(perk);
                return (
                  <li key={perk} className="flex gap-2">
                    {ai ? <Sparkle className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />}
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
                <Button className="w-full justify-center" variant={c.id === "pro" ? "spark" : "primary"} onClick={() => upgrade(c.id)} data-testid={`upgrade-${c.id}`}>
                  {p.purchasesEnabled ? `Get ${c.name}` : "Coming soon"}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 text-center text-sm text-ink-2">
        <Sparkle className="me-1 inline h-3.5 w-3.5 text-accent" />1 AI credit = one AI action (a PDF chat message, an AI text scan, a summary, an HD cutout or an AI background). Transcription uses 1 credit per 10 minutes. Everything else is free and unlimited.
      </p>
    </div>
  );
}
