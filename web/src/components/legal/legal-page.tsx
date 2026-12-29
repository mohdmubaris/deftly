import type { ReactNode } from "react";
import Link from "next/link";
import { LEGAL_PAGES, legal, operatorLine } from "@/lib/legal";

export function LegalPage({ title, intro, toc, children }: { title: string; intro: ReactNode; toc: { id: string; label: string }[]; children: ReactNode }) {
  return (
    <div className="wrap grid gap-10 py-12 lg:grid-cols-[220px_1fr]">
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
      <article className="legal min-w-0 max-w-3xl">
        <p className="text-sm font-medium text-accent">Legal</p>
        <h1 className="mt-2 text-4xl font-medium tracking-[-0.02em] text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-3">Last updated: {legal.updated}</p>
        <div className="mt-6 rounded-[24px] border border-line bg-surface p-5">{intro}</div>
        {children}
        <nav aria-label="Other policies" className="mt-14 border-t border-line pt-6 text-sm">
          <p className="!text-ink">Other policies</p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
            {LEGAL_PAGES.filter((p) => p.label !== title).map((p) => (
              <Link key={p.href} href={p.href}>
                {p.label}
              </Link>
            ))}
          </div>
          <p className="mt-6 text-xs">{operatorLine}</p>
        </nav>
      </article>
    </div>
  );
}
