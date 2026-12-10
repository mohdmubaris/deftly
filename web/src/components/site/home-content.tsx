"use client";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useConfig } from "@/lib/client/config";
import { Sparkle } from "./ai-badge";
import { Emoji3D } from "./emoji3d";

/** Hero copy — editable in the dashboard (Site & apps → Content). */
export function HeroCopy() {
  const c = useConfig().config.content;
  return (
    <>
      <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-sm font-medium text-ink-2 backdrop-blur">
        <span className="relative flex h-2 w-2">
          <span className="absolute inset-0 animate-ripple rounded-full bg-accent" />
          <span className="relative h-2 w-2 rounded-full bg-accent" />
        </span>
        {c.heroEyebrow} <Sparkle className="h-3.5 w-3.5 animate-twinkle text-accent" />
      </span>
      <h1 className="mt-6 text-balance text-[44px] font-extrabold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[68px]">
        {c.heroTitle} {c.heroHighlight && <span className="text-grad">{c.heroHighlight}</span>}{" "}
        <Emoji3D name="wave" size={64} motion="wiggle" className="inline-block h-[0.9em] w-[0.9em] align-[-0.08em]" />
      </h1>
      <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-ink-2 sm:text-xl">{c.heroSubtitle}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href="/tools" size="lg" className="animate-glow" data-testid="hero-cta">
          {c.ctaPrimary} <ArrowRight className="h-5 w-5 rtl:-scale-x-100" />
        </ButtonLink>
        {c.ctaSecondary && (
          <ButtonLink href="/download" size="lg" variant="secondary">
            {c.ctaSecondary}
          </ButtonLink>
        )}
      </div>
      <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-ink-2" aria-label="Why Deftly">
        {["🔒 Files never leave your device", "🎁 Free, no sign-up", "🚫 No ads or watermarks"].map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </>
  );
}

export function HomeFaq() {
  const faq = useConfig().config.content.faq;
  return (
    <div className="mt-10 space-y-3">
      {faq.map((f) => (
        <details key={f.q} className="card group p-0 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-lg font-semibold text-ink">
            {f.q}
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-accent transition group-open:rotate-45">+</span>
          </summary>
          <p className="whitespace-pre-line px-6 pb-6 leading-relaxed text-ink-2">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
