import { parseInline, safeHref, type Inline } from "@/components/tools/notes/markdown-lite";

/**
 * Markdown subset for our own articles: ## / ### headings, paragraphs, lists, tables, > quotes,
 * **bold**, *italic*, `code` and links. Parses to a tree that React renders, never to HTML strings.
 */
export type ArticleBlock =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: 2 | 3; id: string; text: string; c: Inline[] }
  | { t: "list"; ordered: boolean; items: Inline[][] }
  | { t: "quote"; c: Inline[] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] };

/** Site-relative paths ("/tools/notes?tab=todo") plus everything notes allow. "//host" is rejected. */
export const articleHref = (raw: string) => (/^\/(?!\/)[A-Za-z0-9\-/_?=&#.%]*$/.test(raw.trim()) ? raw.trim() : safeHref(raw));

export const inline = (src: string) => parseInline(src, 0, articleHref);
export const inlineText = (nodes: Inline[]): string => nodes.map((n) => ("v" in n ? n.v : inlineText(n.c))).join("");
export const slugify = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));

export function parseArticle(src: string): ArticleBlock[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const out: ArticleBlock[] = [];
  const ids = new Map<string, number>();
  let i = 0;
  const isBlockStart = (l: string) => /^(#{2,3}\s|[-*]\s|\d{1,3}\.\s|>|\|)/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{2,3})\s+(.*)$/.exec(line);
    if (h) {
      const c = inline(h[2]);
      const text = inlineText(c);
      const base = slugify(text) || "section";
      const n = ids.get(base) ?? 0;
      ids.set(base, n + 1);
      out.push({ t: "h", level: h[1].length as 2 | 3, id: n ? `${base}-${n + 1}` : base, text, c });
      i++;
      continue;
    }
    if (line.startsWith("|") && /^\|[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      const rows: Inline[][][] = [];
      for (i += 2; i < lines.length && lines[i].startsWith("|"); i++) rows.push(cells(lines[i]));
      out.push({ t: "table", head, rows });
      continue;
    }
    if (line.startsWith(">")) {
      const q: string[] = [];
      for (; i < lines.length && lines[i].startsWith(">"); i++) q.push(lines[i].replace(/^>\s?/, ""));
      out.push({ t: "quote", c: inline(q.join(" ")) });
      continue;
    }
    const marker = /^[-*]\s+/.test(line) ? /^[-*]\s+/ : /^\d{1,3}\.\s+/.test(line) ? /^\d{1,3}\.\s+/ : null;
    if (marker) {
      const items: string[] = [];
      for (; i < lines.length && lines[i].trim(); i++) {
        if (marker.test(lines[i])) items.push(lines[i].replace(marker, ""));
        else if (/^\s+\S/.test(lines[i]) && items.length) items[items.length - 1] += ` ${lines[i].trim()}`;
        else break;
      }
      out.push({ t: "list", ordered: marker.source.startsWith("^\\d"), items: items.map(inline) });
      continue;
    }
    const p = [line];
    for (i++; i < lines.length && lines[i].trim() && !isBlockStart(lines[i]); i++) p.push(lines[i]);
    out.push({ t: "p", c: inline(p.join(" ")) });
  }
  return out;
}
