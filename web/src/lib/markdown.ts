/**
 * A tiny, safe Markdown subset for blog posts and guides. It parses to a plain AST that is rendered
 * as React elements — raw HTML is never interpreted (it shows as text), and links are restricted to
 * site-relative paths, #anchors, https:// and mailto:.
 *
 * Blocks: `## h2`, `### h3`, paragraphs, `- ` / `* ` lists, `1. ` ordered lists, `> ` quotes (tips),
 * pipe tables (`| a | b |` + `|---|---|`). Inline: **bold**, *italic*, `code`, [text](href).
 */

export type Inline =
  | { type: "text"; value: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; external: boolean; children: Inline[] };

export type Block =
  | { type: "heading"; level: 2 | 3; id: string; children: Inline[] }
  | { type: "paragraph"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "quote"; children: Inline[] }
  | { type: "table"; head: Inline[][]; rows: Inline[][][] };

/** Returns the href if it is allowed, otherwise null (the link text is kept as plain text). */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/[\s<>"'`\\]/.test(href) || href.length > 500) return null;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  if (href.startsWith("#")) return href;
  if (/^https:\/\/[a-z0-9.-]+(?:[/?#]|$)/i.test(href)) return href;
  if (/^mailto:[^@]+@[^@]+$/i.test(href)) return href;
  return null;
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[*_`[\]()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

/** Parses inline Markdown. Unknown or unbalanced markers are left as literal text. */
export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ type: "text", value: text });
    text = "";
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: "code", value: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (ch === "*" && src[i + 1] === "*") {
      const end = src.indexOf("**", i + 2);
      if (end > i + 2) {
        flush();
        out.push({ type: "strong", children: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (ch === "*" && src[i + 1] !== "*" && src[i + 1] !== " ") {
      const end = src.indexOf("*", i + 1);
      if (end > i + 1 && src[end - 1] !== " ") {
        flush();
        out.push({ type: "em", children: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === "[") {
      const close = src.indexOf("](", i + 1);
      const end = close > -1 ? src.indexOf(")", close + 2) : -1;
      if (close > i && end > close) {
        const label = src.slice(i + 1, close);
        const href = safeHref(src.slice(close + 2, end));
        flush();
        if (href) out.push({ type: "link", href, external: href.startsWith("https://") || href.startsWith("mailto:"), children: parseInline(label) });
        else out.push(...parseInline(label));
        i = end + 1;
        continue;
      }
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}

const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

/** Parses a Markdown subset document into blocks. */
export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const used = new Map<string, number>();
  const uniqueId = (text: string) => {
    const base = slugify(text) || "section";
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    return n ? `${base}-${n + 1}` : base;
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t) {
      i++;
      continue;
    }
    const h = /^(#{2,3})\s+(.+)$/.exec(t);
    if (h) {
      blocks.push({ type: "heading", level: h[1].length as 2 | 3, id: uniqueId(h[2]), children: parseInline(h[2]) });
      i++;
      continue;
    }
    if (/^[-*]\s+/.test(t) || /^\d+[.)]\s+/.test(t)) {
      const ordered = /^\d/.test(t);
      const re = ordered ? /^\d+[.)]\s+/ : /^[-*]\s+/;
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        const l = lines[i].trim();
        if (re.test(l)) items.push(l.replace(re, ""));
        else if (items.length) items[items.length - 1] += ` ${l}`;
        i++;
      }
      blocks.push({ type: "list", ordered, items: items.map(parseInline) });
      continue;
    }
    if (t.startsWith(">")) {
      const parts: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        parts.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "quote", children: parseInline(parts.join(" ")) });
      continue;
    }
    if (t.startsWith("|") && i + 1 < lines.length && /^\|?\s*:?-{3,}/.test(lines[i + 1].trim())) {
      const head = splitRow(t).map(parseInline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(splitRow(lines[i]).map(parseInline));
        i++;
      }
      blocks.push({ type: "table", head, rows });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|[-*]\s|\d+[.)]\s|>|\|)/.test(lines[i].trim())) {
      para.push(lines[i].trim());
      i++;
    }
    if (para.length === 0) {
      // A line that looked like a block start but wasn't one (e.g. a lone "|"): keep it as text.
      para.push(t);
      i++;
    }
    blocks.push({ type: "paragraph", children: parseInline(para.join(" ")) });
  }
  return blocks;
}

/** Plain text of inline nodes (for word counts, excerpts and JSON-LD). */
export function inlineText(nodes: Inline[]): string {
  return nodes.map((n) => (n.type === "text" || n.type === "code" ? n.value : inlineText(n.children))).join("");
}

export function plainText(src: string): string {
  return parseMarkdown(src)
    .map((b) => {
      if (b.type === "list") return b.items.map(inlineText).join(" ");
      if (b.type === "table") return [...b.head, ...b.rows.flat()].map(inlineText).join(" ");
      return inlineText(b.children);
    })
    .join("\n");
}

export const wordCount = (src: string) => plainText(src).split(/\s+/).filter(Boolean).length;

/** Minutes to read at ~220 words per minute (minimum 1). */
export const readingMinutes = (src: string) => Math.max(1, Math.round(wordCount(src) / 220));

export function headings(src: string) {
  return parseMarkdown(src)
    .filter((b): b is Extract<Block, { type: "heading" }> => b.type === "heading" && b.level === 2)
    .map((b) => ({ id: b.id, text: inlineText(b.children) }));
}
