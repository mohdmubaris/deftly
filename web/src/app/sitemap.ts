import type { MetadataRoute } from "next";
import { POSTS } from "@/content/blog";
import { CONVERT_PAIRS } from "@/lib/seo/convert-pairs";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";
import { LEGAL_PAGES } from "@/lib/legal";
import { USE_CASES } from "@/lib/seo/use-cases";
import { site } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number, lastModified?: string) => ({ url: `${site.url}${path}`, changeFrequency: "weekly" as const, priority, ...(lastModified ? { lastModified } : {}) });
  return [
    page("", 1),
    page("/tools", 0.9),
    page("/boards", 0.9),
    ...TOOLS.map((t) => page(`/tools/${t.slug}`, 0.9)),
    ...["/pricing", "/download", "/blog", "/convert", "/how-to", "/for"].map((p) => page(p, 0.7)),
    ...CONVERT_PAIRS.map((p) => page(`/convert/${p.slug}`, 0.7)),
    ...HOW_TO_GUIDES.map((g) => page(`/how-to/${g.slug}`, 0.7)),
    ...USE_CASES.map((u) => page(`/for/${u.slug}`, 0.7)),
    ...POSTS.map((p) => page(`/blog/${p.slug}`, 0.6, p.updated ?? p.published)),
    ...[...LEGAL_PAGES.map((p) => p.href), "/account/delete"].map((p) => page(p, 0.3)),
  ];
}
