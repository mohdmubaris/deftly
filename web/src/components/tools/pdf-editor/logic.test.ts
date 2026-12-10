import { describe, expect, it } from "vitest";
import {
  baseToDisplay,
  baseToPdf,
  baseToScreen,
  chunkPages,
  detectKind,
  displaySize,
  displayToBase,
  findAll,
  formatPageList,
  hexToRgb01,
  isMostlyRtl,
  mailtoLink,
  normRot,
  outputName,
  paginate,
  parsePageRanges,
  parseRangeGroups,
  rotatedBoxOrigin,
  screenToBase,
  shapePath,
  smoothStroke,
  strokeToPath,
  wrapText,
  type Rot,
} from "./logic";
import { addAnnot, commit, deletePages, duplicatePage, hitTest, initHistory, isIdentityLayout, movePage, redo, resizeAnnot, rotatePages, translateAnnot, undo, type DocState, type TextAnnot } from "./model";
import { htmlToText, markdownToHtml, safeHref, sanitizeHtml } from "./sanitize";

describe("parsePageRanges", () => {
  it("parses singles, ranges and open ranges (1-based in, 0-based out)", () => {
    expect(parsePageRanges("1-3, 5", 10)).toEqual({ pages: [0, 1, 2, 4], error: null });
    expect(parsePageRanges("8-", 10).pages).toEqual([7, 8, 9]);
    expect(parsePageRanges("-3", 10).pages).toEqual([0, 1, 2]);
    expect(parsePageRanges("2 to 4", 10).pages).toEqual([1, 2, 3]);
    expect(parsePageRanges("3–1", 10).pages).toEqual([2, 1, 0]);
  });
  it("supports keywords and removes duplicates", () => {
    expect(parsePageRanges("odd", 5).pages).toEqual([0, 2, 4]);
    expect(parsePageRanges("even", 5).pages).toEqual([1, 3]);
    expect(parsePageRanges("last", 5).pages).toEqual([4]);
    expect(parsePageRanges("all", 3).pages).toEqual([0, 1, 2]);
    expect(parsePageRanges("1,1,2-3,2", 5).pages).toEqual([0, 1, 2]);
    expect(parsePageRanges("2-last", 4).pages).toEqual([1, 2, 3]);
  });
  it("reports friendly errors", () => {
    expect(parsePageRanges("", 5).error).toMatch(/Type the pages/);
    expect(parsePageRanges("12", 5).error).toMatch(/doesn't exist/);
    expect(parsePageRanges("0", 5).error).toMatch(/doesn't exist/);
    expect(parsePageRanges("abc", 5).error).toMatch(/isn't a page/);
    expect(parsePageRanges("-", 5).error).toMatch(/isn't a page/);
  });
  it("keeps groups for split", () => {
    expect(parseRangeGroups("1-2; 3, 4-5", 5).groups).toEqual([[0, 1], [2], [3, 4]]);
    expect(chunkPages(5, 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(formatPageList([0, 1, 2, 4, 6, 7])).toBe("1-3, 5, 7-8");
  });
});

describe("coordinate transforms", () => {
  const W = 600;
  const H = 800;
  const rots: Rot[] = [0, 90, 180, 270];
  it("display ↔ base round-trips for every rotation", () => {
    for (const r of rots) {
      for (const p of [{ x: 0, y: 0 }, { x: 123, y: 456 }, { x: W, y: H }]) {
        expect(displayToBase(baseToDisplay(p, W, H, r), W, H, r)).toEqual(p);
      }
    }
  });
  it("maps corners like a clockwise page rotation", () => {
    // Top-left of the page goes to the top-right when rotated 90° clockwise.
    expect(baseToDisplay({ x: 0, y: 0 }, W, H, 90)).toEqual({ x: H, y: 0 });
    expect(baseToDisplay({ x: W, y: 0 }, W, H, 90)).toEqual({ x: H, y: W });
    expect(baseToDisplay({ x: 0, y: 0 }, W, H, 180)).toEqual({ x: W, y: H });
    expect(baseToDisplay({ x: 0, y: 0 }, W, H, 270)).toEqual({ x: 0, y: W });
    expect(displaySize(W, H, 90)).toEqual({ w: H, h: W });
  });
  it("screen ↔ base accounts for the element position and zoom", () => {
    const rect = { left: 100, top: 50 };
    for (const r of rots) {
      const p = { x: 200, y: 300 };
      const s = baseToScreen(p, rect, 1.5, W, H, r);
      const back = screenToBase(s, rect, 1.5, W, H, r);
      expect(back.x).toBeCloseTo(200);
      expect(back.y).toBeCloseTo(300);
    }
    expect(screenToBase({ x: 100, y: 50 }, rect, 2, W, H, 0)).toEqual({ x: 0, y: 0 });
  });
  it("base → PDF flips y and adds the crop box offset", () => {
    expect(baseToPdf({ x: 10, y: 20 }, { x0: 5, y0: 7, w: W, h: H })).toEqual({ x: 15, y: 7 + H - 20 });
  });
  it("finds the bottom-left origin for rotated boxes", () => {
    expect(rotatedBoxOrigin({ x: 100, y: 100 }, 40, 20, 0)).toEqual({ x: 80, y: 90 });
    const o = rotatedBoxOrigin({ x: 100, y: 100 }, 40, 20, 90);
    expect(o.x).toBeCloseTo(110);
    expect(o.y).toBeCloseTo(80);
  });
  it("normalises rotations", () => {
    expect(normRot(-90)).toBe(270);
    expect(normRot(450)).toBe(90);
    expect(normRot(359)).toBe(0);
  });
});

describe("strokes", () => {
  it("smooths jitter but keeps the end points", () => {
    const pts = Array.from({ length: 20 }, (_, i) => ({ x: i * 5, y: i % 2 ? 4 : -4 }));
    const s = smoothStroke(pts, 0.6);
    expect(s[0]).toEqual(pts[0]);
    expect(s[s.length - 1]).toEqual(pts[pts.length - 1]);
    const jitter = (a: { y: number }[]) => a.slice(1, -1).reduce((m, p) => Math.max(m, Math.abs(p.y)), 0);
    expect(jitter(s)).toBeLessThan(jitter(pts));
  });
  it("drops points that are too close", () => {
    const s = smoothStroke([{ x: 0, y: 0 }, { x: 0.1, y: 0 }, { x: 0.2, y: 0 }, { x: 10, y: 0 }], 0, 1);
    expect(s).toHaveLength(2);
  });
  it("builds SVG paths", () => {
    expect(strokeToPath([])).toBe("");
    expect(strokeToPath([{ x: 1, y: 2 }])).toMatch(/^M1 2 L/);
    expect(strokeToPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 10 }])).toBe("M0 0 Q10 0 15 5 L20 10");
    expect(shapePath("rect", { x: 10, y: 10 }, { x: 0, y: 0 })).toBe("M0 0 H10 V10 H0 Z");
    expect(shapePath("ellipse", { x: 0, y: 0 }, { x: 10, y: 10 })).toMatch(/^M0 5 C/);
    expect(shapePath("arrow", { x: 0, y: 0 }, { x: 100, y: 0 }).match(/M/g)).toHaveLength(2);
  });
  it("parses colours", () => {
    expect(hexToRgb01("#ff0000")).toEqual([1, 0, 0]);
    expect(hexToRgb01("0f0")).toEqual([0, 1, 0]);
    expect(hexToRgb01("nope")).toEqual([0, 0, 0]);
  });
});

describe("text helpers", () => {
  const measure = (s: string) => s.length;
  it("wraps words and breaks long ones", () => {
    expect(wrapText("one two three four", 9, measure)).toEqual(["one two", "three", "four"]);
    expect(wrapText("abcdefghij", 4, measure)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapText("a\n\nb", 10, measure)).toEqual(["a", "", "b"]);
    expect(paginate([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(paginate([], 2)).toEqual([[]]);
  });
  it("detects RTL text, file kinds and names", () => {
    expect(isMostlyRtl("مرحبا بالعالم")).toBe(true);
    expect(isMostlyRtl("Hello مرحبا world")).toBe(false);
    expect(detectKind("a.PDF", "")).toBe("pdf");
    expect(detectKind("x.docx", "")).toBe("docx");
    expect(detectKind("x", "image/heic")).toBe("image");
    expect(detectKind("readme.md", "")).toBe("markdown");
    expect(detectKind("a.zip", "application/zip")).toBe("unknown");
    expect(outputName("My: contract.pdf", "signed")).toBe("My- contract-signed.pdf");
    expect(findAll("Hello hello HELLO", "hello")).toEqual([[0, 5], [6, 11], [12, 17]]);
  });
  it("builds a mailto link with only a subject and note", () => {
    const l = mailtoLink("a&b.pdf");
    expect(l.startsWith("mailto:?subject=")).toBe(true);
    expect(l).toContain(encodeURIComponent("a&b.pdf"));
  });
});

describe("sanitizeHtml", () => {
  it("drops scripts, styles and event handlers", () => {
    const out = sanitizeHtml(`<p onclick="x()">Hi<script>alert(1)</script><style>p{}</style></p><img src=x onerror=alert(1)>`);
    expect(out).toBe("<p>Hi</p><img loading=\"lazy\" decoding=\"async\">");
    expect(out).not.toMatch(/script|onerror|onclick|alert/);
  });
  it("only allows safe link targets", () => {
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeHtml('<a href="java&#115;cript&colon;alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeHtml('<a href=" &#x6A;avascript:1">x</a>')).toBe("<a>x</a>");
    expect(sanitizeHtml('<a href="https://example.com/?a=1&b=2">x</a>')).toBe(
      '<a href="https://example.com/?a=1&amp;b=2" target="_blank" rel="noopener noreferrer nofollow">x</a>',
    );
    expect(safeHref("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(safeHref("data:text/html,<b>")).toBeNull();
  });
  it("only allows inline raster images", () => {
    expect(sanitizeHtml('<img src="data:image/png;base64,AAAA" alt="a">')).toContain('src="data:image/png;base64,AAAA"');
    expect(sanitizeHtml('<img src="data:image/svg+xml;base64,AAAA">')).not.toContain("src=");
    expect(sanitizeHtml('<img src="https://tracker.example/p.gif">')).not.toContain("src=");
  });
  it("removes dangerous containers with their content and unknown tags without it", () => {
    expect(sanitizeHtml("<iframe src=x>bad</iframe><svg><script>1</script></svg>ok")).toBe("ok");
    expect(sanitizeHtml("<custom-el>text</custom-el>")).toBe("text");
    expect(sanitizeHtml("<!-- c --><!doctype html><p>a</p>")).toBe("<p>a</p>");
  });
  it("balances tags and escapes stray markup", () => {
    expect(sanitizeHtml("<p><strong>bold")).toBe("<p><strong>bold</strong></p>");
    expect(sanitizeHtml("</div>a < b & c")).toBe("a &lt; b &amp; c");
    expect(sanitizeHtml("<p>x</strong></p>")).toBe("<p>x</p>");
    expect(sanitizeHtml('<td colspan="2" style="x">a</td>')).toBe('<td colspan="2">a</td>');
    expect(sanitizeHtml('<p title="a&quot;onmouseover=&quot;x">t</p>')).toBe('<p title="a&quot;onmouseover=&quot;x">t</p>');
  });
  it("renders markdown safely", () => {
    const html = markdownToHtml("# Title\n\nSome **bold** and [link](javascript:alert(1)) <b>raw</b>\n\n- a\n- b\n\n```\n<x>\n```");
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).not.toContain("javascript");
    expect(html).toContain("&lt;b&gt;raw&lt;/b&gt;");
    expect(html).toContain("<ul><li>a</li><li>b</li></ul>");
    expect(html).toContain("<pre><code>&lt;x&gt;</code></pre>");
    expect(htmlToText("<h1>A</h1><p>b &amp; c</p><ul><li>x</li></ul>")).toBe("A\nb & c\n• x");
  });
});

describe("document model", () => {
  const doc = (): DocState => ({
    pages: [
      { id: "p1", src: "s", index: 0, rotate: 0 },
      { id: "p2", src: "s", index: 1, rotate: 0 },
      { id: "p3", src: "s", index: 2, rotate: 0 },
    ],
    annots: {},
  });
  it("undo / redo", () => {
    let h = initHistory(doc());
    h = commit(h, (d) => movePage(d, 0, 2));
    expect(h.present.pages.map((p) => p.id)).toEqual(["p2", "p3", "p1"]);
    h = undo(h);
    expect(h.present.pages.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    h = redo(h);
    expect(h.present.pages[2].id).toBe("p1");
    expect(commit(h, (d) => d)).toBe(h);
  });
  it("page tools", () => {
    let d = rotatePages(doc(), ["p1"], -90);
    expect(d.pages[0].rotate).toBe(270);
    d = addAnnot(d, "p2", { id: "a", kind: "whiteout", a: { x: 0, y: 0 }, b: { x: 10, y: 10 } });
    let n = 0;
    d = duplicatePage(d, "p2", () => `n${++n}`);
    expect(d.pages.map((p) => p.id)).toEqual(["p1", "p2", "n1", "p3"]);
    expect(d.annots.n1).toHaveLength(1);
    d = deletePages(d, ["p2"]);
    expect(d.annots.p2).toBeUndefined();
    expect(isIdentityLayout(doc().pages, "s", 3)).toBe(true);
    // p1, copy-of-p2, p3 still matches the source order 0,1,2.
    expect(isIdentityLayout(d.pages, "s", 3)).toBe(true);
    expect(isIdentityLayout(movePage(d, 0, 1).pages, "s", 3)).toBe(false);
  });
  it("moves, resizes and hit-tests annotations", () => {
    const t: TextAnnot = { id: "t", kind: "text", c: { x: 50, y: 50 }, w: 40, h: 20, rot: 0, text: "Hi", color: "#000", size: 12 };
    const moved = translateAnnot(t, 10, 5) as TextAnnot;
    expect(moved.c).toEqual({ x: 60, y: 55 });
    const big = resizeAnnot(t, 40, 0) as TextAnnot;
    expect(big.w).toBeCloseTo(80);
    expect(big.size).toBeCloseTo(24);
    // Top-left stays put.
    expect(big.c.x - big.w / 2).toBeCloseTo(30);
    expect(big.c.y - big.h / 2).toBeCloseTo(40);
    expect(hitTest([t], { x: 50, y: 50 })?.id).toBe("t");
    expect(hitTest([t], { x: 200, y: 200 })).toBeNull();
  });
});
