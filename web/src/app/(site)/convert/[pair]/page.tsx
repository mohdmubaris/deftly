import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InlineText } from "@/components/blog/article";
import { JsonLd } from "@/components/seo/json-ld";
import { Breadcrumbs, FaqList, LinkList, ToolCta } from "@/components/seo/parts";
import { copyrightLd } from "@/lib/legal";
import { CONVERT_PAIRS } from "@/lib/seo/convert-pairs";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";

type Props = { params: Promise<{ pair: string }> };
const find = (slug: string) => CONVERT_PAIRS.find((p) => p.slug === slug);

// Every page is prerendered, so block instead of streaming a shell (keeps real 404 status codes).
export const instant = false;

export const generateStaticParams = () => CONVERT_PAIRS.map((p) => ({ pair: p.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = find((await params).pair);
  if (!p) return { title: "Converter not found", robots: { index: false } };
  const path = `/convert/${p.slug}`;
  return { title: p.title, description: p.description, alternates: { canonical: path }, openGraph: { url: path, title: p.title, description: p.description, images: ["/og-image.png"] } };
}

const h2 = "text-[26px] font-medium tracking-[-0.015em] text-ink";

export default async function ConvertPage({ params }: Props) {
  const p = find((await params).pair);
  if (!p) notFound();
  const query = p.toolQuery ?? "";
  return (
    <div className="wrap pt-10">
      <JsonLd data={{ "@type": "HowTo", name: p.h1, description: p.description, ...copyrightLd, step: p.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s })) }} />
      <Breadcrumbs items={[{ href: "/convert", label: "Converters" }]} current={`${p.from} to ${p.to}`} />
      <div className="mt-8 grid items-center gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
        <div>
          <h1 className="text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">{p.h1}</h1>
          <p className="mt-5 max-w-xl text-[17px] leading-7 text-ink-2 [&_strong]:font-medium [&_strong]:text-ink">
            <InlineText text={p.intro} />
          </p>
        </div>
        <div>
          <div aria-hidden className="mb-4 flex items-center justify-between rounded-[24px] border border-line bg-surface-2 px-6 py-7 font-mono text-2xl sm:px-10 sm:text-3xl">
            <span className="text-ink-3">.{p.from.toLowerCase()}</span>
            <ArrowRight className="h-6 w-6 text-accent" strokeWidth={1.75} />
            <span className="text-ink">.{p.to.toLowerCase()}</span>
          </div>
          <ToolCta slug={p.tool} query={query} label={`Convert ${p.from} to ${p.to}`} />
        </div>
      </div>

      <div className="mt-16 grid gap-12 border-t border-line pt-14 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-20">
        <div className="max-w-[760px] space-y-14">
          <section>
            <h2 className={h2}>
              How to convert {p.from} to {p.to}
            </h2>
            <ol className="mt-5 space-y-4">
              {p.steps.map((s, i) => (
                <li key={s} className="flex gap-4">
                  <span className="w-5 shrink-0 font-mono leading-7 text-accent">{i + 1}</span>
                  <span className="leading-7 text-ink-2">{s}</span>
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h2 className={h2}>
              Why people convert {p.from} files
            </h2>
            <ul className="mt-5 space-y-3">
              {p.why.map((w) => (
                <li key={w} className="flex gap-3 leading-7 text-ink-2">
                  <Check className="mt-1.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
                  {w}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className={h2}>
              {p.from} and {p.to} compared
            </h2>
            <dl className="mt-5 grid gap-6 sm:grid-cols-2 sm:gap-8">
              <div>
                <dt className="font-medium text-ink">{p.from}</dt>
                <dd className="mt-1.5 leading-7 text-ink-2">{p.about.from}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink">{p.to}</dt>
                <dd className="mt-1.5 leading-7 text-ink-2">{p.about.to}</dd>
              </div>
            </dl>
          </section>
          <section>
            <h2 className={h2}>Settings that help</h2>
            <ul className="article mt-5">
              {p.tips.map((t) => (
                <li key={t} className="ms-5 list-disc">
                  <InlineText text={t} />
                </li>
              ))}
            </ul>
          </section>
          <FaqList faqs={p.faqs} />
        </div>
        <aside className="space-y-10 lg:sticky lg:top-24 lg:self-start">
          <LinkList title="Related conversions" links={p.related.flatMap((s) => { const r = find(s); return r ? [{ href: `/convert/${r.slug}`, label: `${r.from} to ${r.to}` }] : []; })} />
          <LinkList title="Guides" links={HOW_TO_GUIDES.filter((g) => p.guides.includes(g.slug)).map((g) => ({ href: `/how-to/${g.slug}`, label: g.h1 }))} />
        </aside>
      </div>
    </div>
  );
}
