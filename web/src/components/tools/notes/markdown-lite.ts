/**
 * Markdown-lite for notes: **bold**, *italic* / _italic_, `code`, [links](https://…), bare URLs,
 * "# " headings, "- " / "1. " lists and "- [ ] " checkboxes.
 *
 * It parses to a small tree that React renders as elements — never HTML strings — so text like
 * "<script>" or "<img onerror>" is always shown as plain text. Links are only kept for http(s) and mailto.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "b"; c: Inline[] }
  | { t: "i"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "a"; href: string; c: Inline[] };

export type Block =
  | { t: "p"; c: Inline[] }
  | { t: "h"; level: 1 | 2 | 3; c: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; items: Inline[][] }
  | { t: "task"; done: boolean; c: Inline[]; line: number };

/** Returns the URL when it's safe to link to (http, https, mailto), otherwise null. */
export function safeHref(raw: string): string | null {
  const s = raw.trim();
  // Reject control characters/whitespace tricks like "java\nscript:".
  if (!s || /[\u0000-\u001f\u007f\s]/.test(s)) return null;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:" && url.protocol !== "mailto:") return null;
  return url.href;
}

const MAX_DEPTH = 4;

/** `href` decides which links survive; the default (used for notes) allows absolute links only. */
export function parseInline(src: string, depth = 0, href: (raw: string) => string | null = safeHref): Inline[] {
  const out: Inline[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push({ t: "text", v: buf });
    buf = "";
  };
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    if (depth < MAX_DEPTH) {
      // `code`
      let m = /^`([^`\n]+)`/.exec(rest);
      if (m) {
        flush();
        out.push({ t: "code", v: m[1] });
        i += m[0].length;
        continue;
      }
      // **bold**
      m = /^\*\*(?=\S)([\s\S]*?\S)\*\*/.exec(rest);
      if (m) {
        flush();
        out.push({ t: "b", c: parseInline(m[1], depth + 1, href) });
        i += m[0].length;
        continue;
      }
      // *italic* or _italic_
      m = /^([*_])(?=\S)([^*_\n]*?\S)\1(?![*_\w])/.exec(rest);
      if (m && (m[1] === "*" || !/\w/.test(src[i - 1] ?? ""))) {
        flush();
        out.push({ t: "i", c: parseInline(m[2], depth + 1, href) });
        i += m[0].length;
        continue;
      }
      // [label](url) — the URL may contain one level of balanced parentheses.
      m = /^\[([^\]\n]{1,300})\]\(((?:[^()\s]|\([^()\s]*\)){1,2000})\)/.exec(rest);
      if (m) {
        const url = href(m[2]);
        flush();
        if (url) out.push({ t: "a", href: url, c: parseInline(m[1], depth + 1, href) });
        else out.push({ t: "text", v: m[1] });
        i += m[0].length;
        continue;
      }
    }
    // Bare URL
    const u = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/.exec(rest);
    if (u && !/[\w/]/.test(src[i - 1] ?? "")) {
      const url = href(u[0]);
      if (url) {
        flush();
        out.push({ t: "a", href: url, c: [{ t: "text", v: u[0] }] });
        i += u[0].length;
        continue;
      }
    }
    buf += src[i];
    i++;
  }
  flush();
  return out;
}

export function parseMarkdownLite(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join("\n")) });
    para = [];
  };
  lines.forEach((line, idx) => {
    let m: RegExpExecArray | null;
    if (!line.trim()) return flushPara();
    if ((m = /^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/.exec(line))) {
      flushPara();
      blocks.push({ t: "task", done: m[1] !== " ", c: parseInline(m[2]), line: idx });
      return;
    }
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) {
      flushPara();
      blocks.push({ t: "h", level: m[1].length as 1 | 2 | 3, c: parseInline(m[2]) });
      return;
    }
    if ((m = /^\s*[-*•]\s+(.*)$/.exec(line))) {
      flushPara();
      const last = blocks[blocks.length - 1];
      if (last?.t === "ul") last.items.push(parseInline(m[1]));
      else blocks.push({ t: "ul", items: [parseInline(m[1])] });
      return;
    }
    if ((m = /^\s*\d{1,3}[.)]\s+(.*)$/.exec(line))) {
      flushPara();
      const last = blocks[blocks.length - 1];
      if (last?.t === "ol") last.items.push(parseInline(m[1]));
      else blocks.push({ t: "ol", items: [parseInline(m[1])] });
      return;
    }
    para.push(line);
  });
  flushPara();
  return blocks;
}

/** Toggle the "- [ ]" checkbox on a given source line (for tapping tasks in a rendered note). */
export function toggleTaskLine(src: string, line: number): string {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const l = lines[line];
  if (l === undefined) return src;
  lines[line] = l.replace(/^(\s*[-*]\s+\[)( |x|X)(\])/, (_, a: string, b: string, c: string) => `${a}${b === " " ? "x" : " "}${c}`);
  return lines.join("\n");
}

/** Plain-text preview (markers removed), for search snippets and notifications. */
export function plainText(src: string): string {
  return src
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•]\s+\[[ xX]\]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
