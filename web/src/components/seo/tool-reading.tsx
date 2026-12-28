import { postsForTool } from "@/content/blog";
import { CONVERT_PAIRS } from "@/lib/seo/convert-pairs";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";
import { FaqList, LinkList } from "./parts";

/** Under each tool: its guides, conversions, articles and common questions. */
export function ToolReading({ slug }: { slug: string }) {
  const guides = HOW_TO_GUIDES.filter((g) => g.tool === slug);
  const pairs = CONVERT_PAIRS.filter((p) => p.tool === slug).slice(0, 8);
  const posts = postsForTool(slug);
  const seen = new Set<string>();
  const faqs = [...guides, ...pairs]
    .flatMap((x) => x.faqs.slice(0, 2))
    .filter((f) => !seen.has(f.q) && seen.add(f.q))
    .slice(0, 5);
  return (
    <div className="lazy-section mt-20 border-t border-line pt-14">
      <div className="grid gap-x-12 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
        <LinkList title="Step-by-step guides" links={guides.map((g) => ({ href: `/how-to/${g.slug}`, label: g.h1 }))} />
        <LinkList title="Popular conversions" links={pairs.map((p) => ({ href: `/convert/${p.slug}`, label: `${p.from} to ${p.to}` }))} />
        <LinkList title="From the blog" links={posts.map((p) => ({ href: `/blog/${p.slug}`, label: p.title }))} />
      </div>
      {faqs.length > 0 && (
        <div className="mt-14 max-w-3xl">
          <FaqList faqs={faqs} />
        </div>
      )}
    </div>
  );
}
