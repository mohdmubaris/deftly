import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POSTS } from "@/content/blog";
import { COVER_LINES } from "@/content/blog/cover-lines";
import { articleHref, inlineText, parseArticle } from "@/lib/markdown";
import { CONVERT_PAIRS } from "@/lib/seo/convert-pairs";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";
import { TOOLS, toolBySlug } from "@/lib/tools";

const pages = new Set([
  ...POSTS.map((p) => `/blog/${p.slug}`),
  ...CONVERT_PAIRS.map((p) => `/convert/${p.slug}`),
  ...HOW_TO_GUIDES.map((g) => `/how-to/${g.slug}`),
  ...TOOLS.map((t) => `/tools/${t.slug}`),
]);
const known = (href: string) => pages.has(href.split(/[?#]/)[0]) || existsSync(`src/app/(site)${href.split(/[?#]/)[0]}/page.tsx`);

describe("site content", () => {
  it("lists every post file, with unique slugs, descriptions and a cover line", () => {
    const files = readdirSync("src/content/blog").filter((f) => !["types.ts", "index.ts", "cover-lines.ts"].includes(f));
    expect(POSTS.length).toBe(files.length);
    expect(POSTS.length).toBeGreaterThanOrEqual(30);
    expect(new Set(POSTS.map((p) => p.slug)).size).toBe(POSTS.length);
    expect(new Set(POSTS.map((p) => p.description)).size).toBe(POSTS.length);
    for (const p of POSTS) {
      expect(COVER_LINES[p.slug], p.slug).toBeDefined();
      expect(p.tools.every((t) => toolBySlug(t)), p.slug).toBe(true);
    }
  });

  it("has no broken internal links", () => {
    const text = JSON.stringify([POSTS, CONVERT_PAIRS, HOW_TO_GUIDES]);
    const broken = [...text.matchAll(/\]\((\/[^)]*)\)/g)].map((m) => m[1]).filter((h) => !known(h));
    expect(broken).toEqual([]);
    for (const p of CONVERT_PAIRS) for (const s of p.related) expect(pages.has(`/convert/${s}`), `${p.slug} → ${s}`).toBe(true);
    for (const p of CONVERT_PAIRS) for (const s of p.guides) expect(pages.has(`/how-to/${s}`), `${p.slug} → ${s}`).toBe(true);
    for (const g of HOW_TO_GUIDES) {
      for (const s of g.relatedGuides) expect(pages.has(`/how-to/${s}`), `${g.slug} → ${s}`).toBe(true);
      for (const s of g.relatedPairs) expect(pages.has(`/convert/${s}`), `${g.slug} → ${s}`).toBe(true);
    }
  });

  it("leaves no raw Markdown in parsed articles", () => {
    for (const p of POSTS) {
      for (const b of parseArticle(p.body)) {
        const text = b.t === "table" ? [b.head, ...b.rows].flat().map(inlineText).join(" ") : b.t === "list" ? b.items.map(inlineText).join(" ") : inlineText(b.c);
        expect(text, `${p.slug}: ${text.slice(0, 60)}`).not.toMatch(/\*\*|\]\(|^#|^\||^>/);
      }
    }
  });
});

describe("article links", () => {
  it("allows site paths and rejects anything that could leave or run", () => {
    expect(articleHref("/tools/notes?tab=todo")).toBe("/tools/notes?tab=todo");
    expect(articleHref("//evil.example")).toBeNull();
    expect(articleHref("/\\evil.example")).toBeNull();
    expect(articleHref("javascript:alert(1)")).toBeNull();
  });
});
