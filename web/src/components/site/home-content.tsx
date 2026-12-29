"use client";
import { ArrowRight, Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { JsonLd } from "@/components/seo/json-ld";
import { useConfig } from "@/lib/client/config";

/** Hero copy — editable in the dashboard (Site & apps → Content). */
export function HeroCopy() {
  const c = useConfig().config.content;
  return (
    <>
      {c.heroEyebrow && <p className="text-sm text-ink-2">{c.heroEyebrow}</p>}
      <h1 className="mt-4 text-balance text-[40px] font-medium leading-[1.06] tracking-[-0.03em] text-ink sm:text-[60px] sm:leading-[1.04]">
        {c.heroTitle} {c.heroHighlight && <span className="text-accent">{c.heroHighlight}</span>}
      </h1>
      <p className="mt-6 max-w-[36rem] text-pretty text-lg leading-7 text-ink-2 sm:text-[19px] sm:leading-[30px]">{c.heroSubtitle}</p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <ButtonLink href="/tools" size="lg" data-testid="hero-cta">
          {c.ctaPrimary} <ArrowRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} />
        </ButtonLink>
        {c.ctaSecondary && (
          <ButtonLink href="/download" size="lg" variant="secondary">
            {c.ctaSecondary}
          </ButtonLink>
        )}
      </div>
    </>
  );
}

export function HomeFaq() {
  const faq = useConfig().config.content.faq;
  return (
    <div className="mt-10 divide-y divide-line border-y border-line">
      <JsonLd data={{ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }} />
      {faq.map((f) => (
        <details key={f.q} className="group [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[17px] text-ink">
            {f.q}
            <Plus className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 group-open:rotate-45" strokeWidth={1.5} />
          </summary>
          <p className="max-w-2xl whitespace-pre-line pb-6 leading-7 text-ink-2">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
