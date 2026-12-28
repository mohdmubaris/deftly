import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { ToolIcon } from "@/components/site/tool-icon";
import { ButtonLink } from "@/components/ui/button";
import { site } from "@/lib/site";
import { toolBySlug } from "@/lib/tools";
import { InlineText } from "@/components/blog/article";
import { JsonLd } from "./json-ld";

export interface Crumb {
  href: string;
  label: string;
}

export function Breadcrumbs({ items, current }: { items: Crumb[]; current: string }) {
  return (
    <>
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: [...items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: site.url + c.href })), { "@type": "ListItem", position: items.length + 1, name: current }],
        }}
      />
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm text-ink-3">
        {items.map((c) => (
          <span key={c.href} className="flex shrink-0 items-center gap-2">
            <Link href={c.href} className="transition-colors hover:text-ink">
              {c.label}
            </Link>
            <span aria-hidden>/</span>
          </span>
        ))}
        <span className="truncate text-ink-2" aria-current="page">
          {current}
        </span>
      </nav>
    </>
  );
}

export function FaqList({ faqs, title = "Questions people ask" }: { faqs: { q: string; a: string }[]; title?: string }) {
  if (!faqs.length) return null;
  return (
    <section aria-labelledby="faq">
      <JsonLd data={{ "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }} />
      <h2 id="faq" className="text-[26px] font-medium tracking-[-0.015em] text-ink">
        {title}
      </h2>
      <div className="mt-4 border-t border-line">
        {faqs.map((f) => (
          <details key={f.q} className="group border-b border-line [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] text-ink">
              {f.q}
              <Plus className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-45" strokeWidth={1.75} />
            </summary>
            <p className="max-w-2xl pb-5 leading-7 text-ink-2">
              <InlineText text={f.a} />
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** The tool a page is about, with one action. */
export function ToolCta({ slug, query = "", label }: { slug: string; query?: string; label?: string }) {
  const tool = toolBySlug(slug);
  if (!tool) return null;
  return (
    <div className="card flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <ToolIcon id={tool.id} />
        <div className="min-w-0">
          <p className="font-medium text-ink">{tool.name}</p>
          <p className="text-sm text-ink-2">{tool.short}</p>
        </div>
      </div>
      <ButtonLink href={`/tools/${tool.slug}${query}`} className="w-full justify-center">
        {label ?? `Open ${tool.name}`}
      </ButtonLink>
      <p className="text-center text-xs text-ink-3">Free, no sign-up, files stay on your device</p>
    </div>
  );
}

export function LinkList({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  if (!links.length) return null;
  return (
    <div>
      <p className="text-sm text-ink-3">{title}</p>
      <ul className="mt-2">
        {links.map((l) => (
          <li key={l.href} className="border-b border-line last:border-0">
            <Link href={l.href} className="group flex items-center justify-between gap-3 py-2.5 text-[15px] text-ink">
              {l.label}
              <ArrowRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
