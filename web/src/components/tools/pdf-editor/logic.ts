/**
 * PDF Studio — pure helpers (no DOM). Unit tested in logic.test.ts.
 *
 * Coordinate spaces used by the editor:
 *  - **base**: the page's crop box *before* any rotation, in PDF points, origin top-left, y down.
 *    Annotations are stored in base space so they survive page rotation.
 *  - **display**: the page as the user sees it (rotation applied), in PDF points, origin top-left, y down.
 *  - **screen**: CSS pixels on screen (display × zoom, offset by the page element's position).
 *  - **pdf**: PDF user space (origin bottom-left, y up), used by pdf-lib on export.
 */

export type Rot = 0 | 90 | 180 | 270;
export interface Pt {
  x: number;
  y: number;
}

/** Normalises any angle to 0/90/180/270 (rounded to the nearest quarter turn). */
export function normRot(deg: number): Rot {
  return ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as Rot;
}

/** Size of the page as displayed. */
export function displaySize(w: number, h: number, rot: Rot): { w: number; h: number } {
  return rot % 180 === 0 ? { w, h } : { w: h, h: w };
}

/** base → display (rotation is clockwise, like /Rotate). */
export function baseToDisplay(p: Pt, w: number, h: number, rot: Rot): Pt {
  switch (rot) {
    case 90:
      return { x: h - p.y, y: p.x };
    case 180:
      return { x: w - p.x, y: h - p.y };
    case 270:
      return { x: p.y, y: w - p.x };
    default:
      return { x: p.x, y: p.y };
  }
}

/** display → base (inverse of baseToDisplay). */
export function displayToBase(p: Pt, w: number, h: number, rot: Rot): Pt {
  switch (rot) {
    case 90:
      return { x: p.y, y: h - p.x };
    case 180:
      return { x: w - p.x, y: h - p.y };
    case 270:
      return { x: w - p.y, y: p.x };
    default:
      return { x: p.x, y: p.y };
  }
}

/** Screen (client) point → base point for a page element at `rect` drawn at `zoom` CSS px per point. */
export function screenToBase(client: Pt, rect: { left: number; top: number }, zoom: number, w: number, h: number, rot: Rot): Pt {
  return displayToBase({ x: (client.x - rect.left) / zoom, y: (client.y - rect.top) / zoom }, w, h, rot);
}

/** Base point → screen (client) point. */
export function baseToScreen(p: Pt, rect: { left: number; top: number }, zoom: number, w: number, h: number, rot: Rot): Pt {
  const d = baseToDisplay(p, w, h, rot);
  return { x: rect.left + d.x * zoom, y: rect.top + d.y * zoom };
}

/** SVG transform for a <g> whose children are in base space, inside an SVG whose viewBox is the display size. */
export function svgBaseTransform(w: number, h: number, rot: Rot): string {
  switch (rot) {
    case 90:
      return `matrix(0 1 -1 0 ${h} 0)`;
    case 180:
      return `matrix(-1 0 0 -1 ${w} ${h})`;
    case 270:
      return `matrix(0 -1 1 0 0 ${w})`;
    default:
      return "";
  }
}

/** Crop box of a page in PDF space. */
export interface CropBox {
  x0: number;
  y0: number;
  w: number;
  h: number;
}

/** base → PDF user space (y flips; crop box offset added). */
export function baseToPdf(p: Pt, box: CropBox): Pt {
  return { x: box.x0 + p.x, y: box.y0 + box.h - p.y };
}

/** Rotates a vector clockwise by `deg` in a y-down space (same as SVG rotate()). */
export function rotateVec(v: Pt, deg: number): Pt {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/**
 * pdf-lib draws images/text from their bottom-left corner and rotates counter-clockwise around it.
 * Given a box centred at `center` (PDF space) of size w×h rotated `ccw` degrees, returns that corner.
 */
export function rotatedBoxOrigin(center: Pt, w: number, h: number, ccw: number): Pt {
  const r = (ccw * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const lx = -w / 2;
  const ly = -h / 2;
  return { x: center.x + lx * c - ly * s, y: center.y + lx * s + ly * c };
}

/** Converts a pointer delta in base space into an item's own upright frame (items are drawn rotated by -rot). */
export const baseDeltaToLocal = (d: Pt, itemRot: number): Pt => rotateVec(d, itemRot);

// ───────── Page ranges ─────────

export interface RangeResult {
  /** 0-based page indexes, in the order written (duplicates removed). */
  pages: number[];
  error: string | null;
}

/**
 * Parses page ranges like "1-3, 5, 8-", "-4", "last", "odd", "even", "all" or "7-5" (reverse).
 * Pages are 1-based for people; the result is 0-based.
 */
export function parsePageRanges(input: string, pageCount: number): RangeResult {
  const groups = parseRangeGroups(input, pageCount);
  if (groups.error) return { pages: [], error: groups.error };
  const seen = new Set<number>();
  const pages: number[] = [];
  for (const g of groups.groups) for (const p of g) if (!seen.has(p)) (seen.add(p), pages.push(p));
  return { pages, error: null };
}

/** Like parsePageRanges, but keeps each comma-separated part as its own group (used by "split"). */
export function parseRangeGroups(input: string, pageCount: number): { groups: number[][]; error: string | null } {
  const text = input.trim().toLowerCase();
  if (!text) return { groups: [], error: "Type the pages you want, e.g. 1-3, 5" };
  if (pageCount < 1) return { groups: [], error: "This document has no pages." };
  const groups: number[][] = [];
  const range = (a: number, b: number) => {
    const out: number[] = [];
    const step = a <= b ? 1 : -1;
    for (let i = a; step > 0 ? i <= b : i >= b; i += step) out.push(i - 1);
    return out;
  };
  for (const raw of text.split(/[,;]+/)) {
    const part = raw.trim().replace(/\s+/g, "");
    if (!part) continue;
    if (part === "all") groups.push(range(1, pageCount));
    else if (part === "odd") groups.push(range(1, pageCount).filter((i) => i % 2 === 0));
    else if (part === "even") groups.push(range(1, pageCount).filter((i) => i % 2 === 1));
    else if (part === "last") groups.push([pageCount - 1]);
    else {
      const m = /^(\d+|last)?(?:(-|–|to)(\d+|last)?)?$/.exec(part);
      if (!m || (!m[1] && !m[3])) return { groups: [], error: `“${raw.trim()}” isn't a page or range.` };
      const num = (s: string | undefined, dflt: number) => (s === undefined ? dflt : s === "last" ? pageCount : Number(s));
      const a = num(m[1], 1);
      const b = m[2] ? num(m[3], pageCount) : a;
      if (a < 1 || b < 1 || a > pageCount || b > pageCount) {
        return { groups: [], error: `Page ${Math.max(a, b) > pageCount ? Math.max(a, b) : Math.min(a, b)} doesn't exist — this document has ${pageCount} page${pageCount === 1 ? "" : "s"}.` };
      }
      groups.push(range(a, b));
    }
  }
  if (!groups.length) return { groups: [], error: "Type the pages you want, e.g. 1-3, 5" };
  return { groups, error: null };
}

/** Splits n pages into chunks of `every` pages: every=2, n=5 → [[0,1],[2,3],[4]]. */
export function chunkPages(n: number, every: number): number[][] {
  const size = Math.max(1, Math.floor(every));
  const out: number[][] = [];
  for (let i = 0; i < n; i += size) out.push(Array.from({ length: Math.min(size, n - i) }, (_, k) => i + k));
  return out;
}

/** Turns 0-based indexes back into a compact label: [0,1,2,4] → "1-3, 5". */
export function formatPageList(pages: number[]): string {
  const parts: string[] = [];
  let i = 0;
  while (i < pages.length) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    parts.push(j > i ? `${pages[i] + 1}-${pages[j] + 1}` : `${pages[i] + 1}`);
    i = j + 1;
  }
  return parts.join(", ");
}

// ───────── Strokes & signatures ─────────

/**
 * Smooths a pointer stroke: drops points closer than `minDist`, then applies an exponential moving
 * average (`factor` 0..1 — higher = smoother, more lag). The first and last points are kept exactly.
 */
export function smoothStroke(points: Pt[], factor = 0.5, minDist = 0.75): Pt[] {
  if (points.length <= 2) return points.slice();
  const filtered: Pt[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const last = filtered[filtered.length - 1];
    if (Math.hypot(points[i].x - last.x, points[i].y - last.y) >= minDist) filtered.push(points[i]);
  }
  filtered.push(points[points.length - 1]);
  const f = Math.min(0.95, Math.max(0, factor));
  const out: Pt[] = [filtered[0]];
  let prev = filtered[0];
  for (let i = 1; i < filtered.length - 1; i++) {
    prev = { x: prev.x * f + filtered[i].x * (1 - f), y: prev.y * f + filtered[i].y * (1 - f) };
    out.push(prev);
  }
  out.push(filtered[filtered.length - 1]);
  return out;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A smooth SVG path through the points (quadratic curves through midpoints). A single point becomes a dot. */
export function strokeToPath(points: Pt[]): string {
  if (!points.length) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M${r2(p.x)} ${r2(p.y)} L${r2(p.x + 0.01)} ${r2(p.y + 0.01)}`;
  }
  if (points.length === 2) return `M${r2(points[0].x)} ${r2(points[0].y)} L${r2(points[1].x)} ${r2(points[1].y)}`;
  let d = `M${r2(points[0].x)} ${r2(points[0].y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const n = points[i + 1];
    d += ` Q${r2(p.x)} ${r2(p.y)} ${r2((p.x + n.x) / 2)} ${r2((p.y + n.y) / 2)}`;
  }
  const last = points[points.length - 1];
  return `${d} L${r2(last.x)} ${r2(last.y)}`;
}

export type ShapeKind = "rect" | "ellipse" | "line" | "arrow";

/** SVG path for a shape between two corner/end points (base space). */
export function shapePath(kind: ShapeKind, a: Pt, b: Pt, strokeWidth = 2): string {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const w = Math.abs(b.x - a.x);
  const h = Math.abs(b.y - a.y);
  switch (kind) {
    case "rect":
      return `M${r2(x)} ${r2(y)} H${r2(x + w)} V${r2(y + h)} H${r2(x)} Z`;
    case "ellipse": {
      // Four cubic Béziers (κ ≈ 0.5523) — portable to PDF without arc support.
      const k = 0.5522847498;
      const rx = w / 2;
      const ry = h / 2;
      const cx = x + rx;
      const cy = y + ry;
      const ox = rx * k;
      const oy = ry * k;
      return [
        `M${r2(cx - rx)} ${r2(cy)}`,
        `C${r2(cx - rx)} ${r2(cy - oy)} ${r2(cx - ox)} ${r2(cy - ry)} ${r2(cx)} ${r2(cy - ry)}`,
        `C${r2(cx + ox)} ${r2(cy - ry)} ${r2(cx + rx)} ${r2(cy - oy)} ${r2(cx + rx)} ${r2(cy)}`,
        `C${r2(cx + rx)} ${r2(cy + oy)} ${r2(cx + ox)} ${r2(cy + ry)} ${r2(cx)} ${r2(cy + ry)}`,
        `C${r2(cx - ox)} ${r2(cy + ry)} ${r2(cx - rx)} ${r2(cy + oy)} ${r2(cx - rx)} ${r2(cy)} Z`,
      ].join(" ");
    }
    case "line":
      return `M${r2(a.x)} ${r2(a.y)} L${r2(b.x)} ${r2(b.y)}`;
    case "arrow": {
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const head = Math.min(len * 0.45, 6 + strokeWidth * 3);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const p1 = { x: b.x - head * Math.cos(ang - Math.PI / 7), y: b.y - head * Math.sin(ang - Math.PI / 7) };
      const p2 = { x: b.x - head * Math.cos(ang + Math.PI / 7), y: b.y - head * Math.sin(ang + Math.PI / 7) };
      return `M${r2(a.x)} ${r2(a.y)} L${r2(b.x)} ${r2(b.y)} M${r2(p1.x)} ${r2(p1.y)} L${r2(b.x)} ${r2(b.y)} L${r2(p2.x)} ${r2(p2.y)}`;
    }
  }
}

/** "#E5243B" → [0.898, 0.141, 0.231] for pdf-lib rgb(). */
export function hexToRgb01(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const s = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as [number, number, number];
}

// ───────── Text layout (document → PDF) ─────────

/**
 * Greedy word wrap with an injected text measurer (canvas in the browser, a stub in tests).
 * Words longer than the line are broken by character. Empty input lines are preserved.
 */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) out.push(line);
      if (measure(word) <= maxWidth) {
        line = word;
        continue;
      }
      let chunk = "";
      for (const ch of Array.from(word)) {
        if (measure(chunk + ch) > maxWidth && chunk) {
          out.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      line = chunk;
    }
    out.push(line);
  }
  return out;
}

/** Groups wrapped lines into pages of `perPage` lines. */
export function paginate<T>(lines: T[], perPage: number): T[][] {
  const n = Math.max(1, Math.floor(perPage));
  const pages: T[][] = [];
  for (let i = 0; i < lines.length; i += n) pages.push(lines.slice(i, i + n));
  return pages.length ? pages : [[]];
}

/** True when text is mostly right-to-left (Arabic/Hebrew), to pick the canvas direction. */
export function isMostlyRtl(text: string): boolean {
  const rtl = (text.match(/[֐-ࣿיִ-﷿ﹰ-﻿]/g) ?? []).length;
  const ltr = (text.match(/[A-Za-zÀ-ɏ]/g) ?? []).length;
  return rtl > ltr;
}

// ───────── Search ─────────

/** Finds every case-insensitive occurrence of `query` in `text`; returns [start, end) pairs. */
export function findAll(text: string, query: string): [number, number][] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [];
  const t = text.toLocaleLowerCase();
  const out: [number, number][] = [];
  let i = t.indexOf(q);
  while (i !== -1) {
    out.push([i, i + q.length]);
    i = t.indexOf(q, i + q.length);
  }
  return out;
}

// ───────── Files ─────────

export type DocKind = "pdf" | "image" | "docx" | "text" | "markdown" | "unknown";

export function detectKind(name: string, type: string): DocKind {
  const n = name.toLowerCase();
  if (type === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/.test(n)) return "image";
  if (type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || n.endsWith(".docx")) return "docx";
  if (type === "text/markdown" || /\.(md|markdown)$/.test(n)) return "markdown";
  if (type.startsWith("text/") || /\.(txt|csv|log|json)$/.test(n)) return "text";
  return "unknown";
}

/** "contract.pdf" → "contract-signed.pdf" */
export function outputName(name: string, suffix: string, ext = "pdf"): string {
  const base = name.replace(/\.[^./\\]+$/, "").replace(/[\\/:*?"<>|]+/g, "-").trim() || "document";
  return `${base}${suffix ? `-${suffix}` : ""}.${ext}`;
}

/** mailto: link that only pre-fills a subject and a friendly note (the file is attached by the user). */
export function mailtoLink(fileName: string, note?: string): string {
  const subject = `Document: ${fileName}`.slice(0, 120);
  const body =
    (note?.trim() ? `${note.trim()}\n\n` : "") + `I've attached "${fileName}".\n\n(Prepared with Snapdeft — the file was edited on my device.)`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
