/**
 * Strict allowlist HTML sanitizer for the document viewer (Word → HTML from mammoth, Markdown).
 * Pure string processing — no DOM — so it behaves identically in tests and every browser.
 *
 * Output is re-serialised from tokens: only allowlisted tags and attributes survive, every attribute
 * value and text run is escaped, URLs must be http(s)/mailto/#, images must be inline data: images,
 * and "dangerous containers" (script, style, iframe, svg…) are dropped together with their content.
 * Tags are balanced, so the result can't break out of its container.
 */

const ALLOWED = new Set([
  "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "strong", "b", "em", "i", "u", "s", "sub", "sup", "small", "mark",
  "ul", "ol", "li", "blockquote", "pre", "code", "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption",
  "a", "img", "span", "div", "figure", "figcaption",
]);
const VOID = new Set(["br", "hr", "img"]);
/** Removed together with everything inside them. */
const DROP_WITH_CONTENT = new Set([
  "script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "textarea", "select", "title", "head",
  "xmp", "plaintext", "frameset", "frame", "noembed", "noframes", "applet", "audio", "video", "canvas", "form", "button",
]);
const GLOBAL_ATTRS = new Set(["dir", "lang", "title"]);
const TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href"]),
  img: new Set(["src", "alt", "width", "height"]),
  td: new Set(["colspan", "rowspan"]),
  th: new Set(["colspan", "rowspan", "scope"]),
  ol: new Set(["start"]),
};
const NUMERIC_ATTRS = new Set(["width", "height", "colspan", "rowspan", "start"]);

const escText = (s: string) => s.replace(/&(?!(?:#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", colon: ":", tab: "\t", newline: "\n", nbsp: " ", sol: "/", lpar: "(", rpar: ")" };

/** Decodes the entities an attacker could use to disguise a URL scheme. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

/** Only http(s), mailto and in-page anchors. */
export function safeHref(raw: string): string | null {
  const v = decodeEntities(raw).replace(/[\u0000- \u007f-\u009f]/g, "");
  if (/^#[\w\-.:]*$/.test(v)) return v;
  if (/^(https?:\/\/|mailto:)/i.test(v)) return v;
  return null;
}

/** Only inline raster images (mammoth embeds Word images as data: URIs). */
export function safeImgSrc(raw: string): string | null {
  const v = decodeEntities(raw).trim();
  return /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=\s]+$/i.test(v) ? v.replace(/\s+/g, "") : null;
}

const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function cleanAttrs(tag: string, rawAttrs: string): string {
  const allowed = TAG_ATTRS[tag];
  let out = "";
  const seen = new Set<string>();
  for (const m of rawAttrs.matchAll(ATTR_RE)) {
    const name = m[1].toLowerCase();
    if (seen.has(name)) continue;
    if (!GLOBAL_ATTRS.has(name) && !allowed?.has(name)) continue;
    let value = m[2] ?? m[3] ?? m[4] ?? "";
    if (name === "href") {
      const v = safeHref(value);
      if (v === null) continue;
      value = v;
    } else if (name === "src") {
      const v = safeImgSrc(value);
      if (v === null) continue;
      value = v;
    } else if (NUMERIC_ATTRS.has(name)) {
      if (!/^\d{1,4}$/.test(value.trim())) continue;
      value = value.trim();
    } else if (name === "dir") {
      if (!/^(ltr|rtl|auto)$/i.test(value)) continue;
    } else {
      value = decodeEntities(value);
    }
    seen.add(name);
    out += ` ${name}="${escAttr(value)}"`;
  }
  if (tag === "a" && seen.has("href")) out += ' target="_blank" rel="noopener noreferrer nofollow"';
  if (tag === "img") out += ' loading="lazy" decoding="async"';
  return out;
}

const TOKEN_RE = /<!--[\s\S]*?(?:-->|$)|<![^>]*>?|<\?[^>]*>?|<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

export function sanitizeHtml(input: string, maxLength = 5_000_000): string {
  const html = input.length > maxLength ? input.slice(0, maxLength) : input;
  let out = "";
  const stack: string[] = [];
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(html))) {
    out += escText(html.slice(last, m.index));
    last = TOKEN_RE.lastIndex;
    const tagName = m[1]?.toLowerCase();
    if (!tagName) continue; // comment, doctype, processing instruction
    const closing = m[0][1] === "/";
    if (DROP_WITH_CONTENT.has(tagName)) {
      if (closing) continue;
      // Skip to the matching close tag (or the end of the input).
      const close = new RegExp(`</${tagName}\\s*>`, "ig");
      close.lastIndex = last;
      const c = close.exec(html);
      last = c ? close.lastIndex : html.length;
      TOKEN_RE.lastIndex = last;
      continue;
    }
    if (!ALLOWED.has(tagName)) continue; // unknown tag: drop the tag, keep its text
    if (closing) {
      const at = stack.lastIndexOf(tagName);
      if (at === -1) continue;
      while (stack.length > at) out += `</${stack.pop()}>`;
      continue;
    }
    out += `<${tagName}${cleanAttrs(tagName, m[2] ?? "")}>`;
    if (!VOID.has(tagName)) stack.push(tagName);
  }
  // A lone "<" that never formed a tag is plain text.
  out += escText(html.slice(last));
  while (stack.length) out += `</${stack.pop()}>`;
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Inline Markdown: `code`, **bold**, *italic*, [links](https://…). Input must already be escaped. */
function inlineMd(s: string): string {
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, text: string, url: string) => {
      const href = safeHref(url);
      return href ? `<a href="${href}">${text}</a>` : text;
    });
}

/** A small, safe Markdown renderer (headings, lists, quotes, code blocks, rules, paragraphs). Output is also sanitised. */
export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let html = "";
  let para: string[] = [];
  let list: "ul" | "ol" | null = null;
  let code: string[] | null = null;
  const flushPara = () => {
    if (para.length) html += `<p>${inlineMd(para.join(" "))}</p>`;
    para = [];
  };
  const closeList = () => {
    if (list) html += `</${list}>`;
    list = null;
  };
  for (const raw of lines) {
    if (code) {
      if (/^```/.test(raw.trim())) {
        html += `<pre><code>${code.join("\n")}</code></pre>`;
        code = null;
      } else code.push(esc(raw));
      continue;
    }
    const line = esc(raw);
    const t = line.trim();
    if (/^```/.test(raw.trim())) {
      flushPara();
      closeList();
      code = [];
      continue;
    }
    if (!t) {
      flushPara();
      closeList();
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(t);
    if (h) {
      flushPara();
      closeList();
      html += `<h${h[1].length}>${inlineMd(h[2])}</h${h[1].length}>`;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) {
      flushPara();
      closeList();
      html += "<hr>";
      continue;
    }
    const ul = /^[-*+]\s+(.*)$/.exec(t);
    const ol = /^\d+[.)]\s+(.*)$/.exec(t);
    if (ul || ol) {
      flushPara();
      const kind = ul ? "ul" : "ol";
      if (list !== kind) {
        closeList();
        html += `<${kind}>`;
        list = kind;
      }
      html += `<li>${inlineMd((ul ?? ol)![1])}</li>`;
      continue;
    }
    if (t.startsWith("&gt;")) {
      flushPara();
      closeList();
      html += `<blockquote>${inlineMd(t.replace(/^(&gt;\s?)+/, ""))}</blockquote>`;
      continue;
    }
    closeList();
    para.push(t);
  }
  if (code) html += `<pre><code>${code.join("\n")}</code></pre>`;
  flushPara();
  closeList();
  return sanitizeHtml(html);
}

/** Plain text of sanitised HTML (for AI and text → PDF). Block elements become line breaks. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(br|hr)\b[^>]*>/gi, "\n")
      .replace(/<\/(p|h[1-6]|li|blockquote|pre|tr|div|figure|table|caption)>/gi, "\n")
      .replace(/<\/(td|th)>/gi, "\t")
      .replace(/<li\b[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
