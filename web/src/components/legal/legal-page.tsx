import type { ReactNode } from "react";
import { site } from "@/lib/site";

export function LegalPage({ title, intro, toc, children }: { title: string; intro: ReactNode; toc: { id: string; label: string }[]; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 lg:grid-cols-[220px_1fr]">
      <nav aria-label="On this page" className="hidden lg:block">
        <div className="sticky top-28 space-y-1 text-sm">
          <p className="mb-2 font-semibold text-ink">On this page</p>
          {toc.map((t) => (
            <a key={t.id} href={`#${t.id}`} className="block rounded-lg px-2 py-1 text-ink-2 hover:bg-surface-2 hover:text-ink">
              {t.label}
            </a>
          ))}
        </div>
      </nav>
      <article className="legal max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Legal</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-3">Last updated: {site.legalUpdated}</p>
        <div className="mt-6 rounded-[24px] border border-line bg-surface p-5">{intro}</div>
        {children}
      </article>
    </div>
  );
}
