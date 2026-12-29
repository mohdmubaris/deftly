import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Article, InlineText } from "@/components/blog/article";
import { JsonLd } from "@/components/seo/json-ld";
import { Breadcrumbs, FaqList, LinkList, ToolCta } from "@/components/seo/parts";
import { parseArticle } from "@/lib/markdown";
import { copyrightLd } from "@/lib/legal";
import { CONVERT_PAIRS } from "@/lib/seo/convert-pairs";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";

type Props = { params: Promise<{ slug: string }> };
const find = (slug: string) => HOW_TO_GUIDES.find((g) => g.slug === slug);

// Every page is prerendered, so block instead of streaming a shell (keeps real 404 status codes).
export const instant = false;

export const generateStaticParams = () => HOW_TO_GUIDES.map((g) => ({ slug: g.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = find((await params).slug);
  if (!g) return { title: "Guide not found", robots: { index: false } };
  const path = `/how-to/${g.slug}`;
  return { title: g.title, description: g.description, alternates: { canonical: path }, openGraph: { type: "article", url: path, title: g.title, description: g.description, images: ["/og-image.png"] } };
}

export default async function HowToPage({ params }: Props) {
  const g = find((await params).slug);
  if (!g) notFound();
  const minutes = Number(/PT(\d+)M/.exec(g.totalTime)?.[1] ?? 0);
  return (
    <div className="wrap pt-10">
      <JsonLd
        data={{
          "@type": "HowTo",
          name: g.h1,
          description: g.description,
          ...copyrightLd,
          totalTime: g.totalTime,
          supply: g.needs.map((n) => ({ "@type": "HowToSupply", name: n })),
          step: g.steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text })),
        }}
      />
      <Breadcrumbs items={[{ href: "/how-to", label: "How-to guides" }]} current={g.h1} />
      <header className="mt-8 max-w-3xl">
        <h1 className="text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">{g.h1}</h1>
        <p className="mt-5 text-[17px] leading-7 text-ink-2 [&_strong]:font-medium [&_strong]:text-ink">
          <InlineText text={g.intro} />
        </p>
        <p className="readout mt-5">
          {g.steps.length} steps{minutes ? ` · about ${minutes} min` : ""}
        </p>
      </header>
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-20">
        <div className="max-w-[760px]">
          <ol className="card divide-y divide-line">
            {g.steps.map((s, i) => (
              <li key={s.name} className="flex gap-5 p-5 sm:p-6">
                <span className="w-5 shrink-0 font-mono text-lg leading-7 text-accent">{i + 1}</span>
                <div>
                  <h2 className="text-lg font-medium leading-7 text-ink">{s.name}</h2>
                  <p className="mt-1 leading-7 text-ink-2">
                    <InlineText text={s.text} />
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {g.sections.map((s) => (
            <section key={s.heading} className="mt-14">
              <h2 className="text-[26px] font-medium tracking-[-0.015em] text-ink">{s.heading}</h2>
              <Article blocks={parseArticle(s.body)} className="mt-4" />
            </section>
          ))}
          <div className="mt-14">
            <FaqList faqs={g.faqs} />
          </div>
        </div>
        <aside className="space-y-10 lg:sticky lg:top-24 lg:self-start">
          <ToolCta slug={g.tool} query={g.toolQuery} />
          <div>
            <p className="text-sm text-ink-3">What you need</p>
            <ul className="mt-2 space-y-1.5 text-[15px] text-ink-2">
              {g.needs.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
          <LinkList title="Related guides" links={g.relatedGuides.flatMap((s) => { const r = find(s); return r ? [{ href: `/how-to/${r.slug}`, label: r.h1 }] : []; })} />
          <LinkList title="Conversions" links={CONVERT_PAIRS.filter((p) => g.relatedPairs.includes(p.slug)).map((p) => ({ href: `/convert/${p.slug}`, label: `${p.from} to ${p.to}` }))} />
        </aside>
      </div>
    </div>
  );
}
