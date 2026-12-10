/**
 * PDF Studio document model — pure data + an undo/redo history. Annotations live in a
 * non-destructive layer (base page space, see logic.ts) and are only flattened on export.
 */
import { baseDeltaToLocal, type Pt, type Rot, type ShapeKind } from "./logic";

export type Tool =
  | "hand"
  | "select"
  | "pen"
  | "highlighter"
  | "text"
  | "rect"
  | "ellipse"
  | "arrow"
  | "line"
  | "whiteout"
  | "redact"
  | "image"
  | "sign"
  | "date";

interface Base {
  id: string;
}
export interface InkAnnot extends Base {
  kind: "ink";
  points: Pt[];
  color: string;
  width: number;
  /** Highlighter: translucent + multiply. */
  highlight?: boolean;
}
export interface ShapeAnnot extends Base {
  kind: "shape";
  shape: ShapeKind;
  a: Pt;
  b: Pt;
  color: string;
  width: number;
}
/** Whiteout covers; redact covers *and* the page is rasterised on export so hidden text is really gone. */
export interface BoxAnnot extends Base {
  kind: "whiteout" | "redact";
  a: Pt;
  b: Pt;
}
/** Upright items (text, images, signatures, stamps): centre in base space, size in their own frame, and the page rotation when placed. */
export interface TextAnnot extends Base {
  kind: "text";
  c: Pt;
  w: number;
  h: number;
  rot: Rot;
  text: string;
  color: string;
  size: number;
  bold?: boolean;
}
export interface ImageAnnot extends Base {
  kind: "image";
  c: Pt;
  w: number;
  h: number;
  rot: Rot;
  /** object URL (blob:) of a PNG/JPEG. */
  src: string;
  mime: "image/png" | "image/jpeg";
  label?: string;
}
export type Annot = InkAnnot | ShapeAnnot | BoxAnnot | TextAnnot | ImageAnnot;

export interface PageRef {
  /** Stable id (annotations are keyed by it, so they follow the page when reordered). */
  id: string;
  /** Which loaded PDF source this page comes from. */
  src: string;
  /** 0-based index in that source. */
  index: number;
  /** Extra clockwise rotation added by the user. */
  rotate: Rot;
}

export interface DocState {
  pages: PageRef[];
  annots: Record<string, Annot[]>;
}

export interface History {
  past: DocState[];
  present: DocState;
  future: DocState[];
}

const LIMIT = 100;

export const emptyDoc = (): DocState => ({ pages: [], annots: {} });
export const initHistory = (present: DocState = emptyDoc()): History => ({ past: [], present, future: [] });

/** Applies a change and records it for undo. A change that returns the same object is ignored. */
export function commit(h: History, change: (d: DocState) => DocState): History {
  const next = change(h.present);
  if (next === h.present) return h;
  return { past: [...h.past.slice(-(LIMIT - 1)), h.present], present: next, future: [] };
}
/** Replaces the present without an undo step (e.g. live preview while dragging). */
export function replace(h: History, change: (d: DocState) => DocState): History {
  const next = change(h.present);
  return next === h.present ? h : { ...h, present: next };
}
export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}
export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

// ───────── Annotation edits ─────────

export function addAnnot(d: DocState, pageId: string, a: Annot): DocState {
  return { ...d, annots: { ...d.annots, [pageId]: [...(d.annots[pageId] ?? []), a] } };
}
export function updateAnnot(d: DocState, pageId: string, id: string, patch: (a: Annot) => Annot): DocState {
  const list = d.annots[pageId];
  if (!list?.some((a) => a.id === id)) return d;
  return { ...d, annots: { ...d.annots, [pageId]: list.map((a) => (a.id === id ? patch(a) : a)) } };
}
export function removeAnnot(d: DocState, pageId: string, id: string): DocState {
  const list = d.annots[pageId];
  if (!list?.some((a) => a.id === id)) return d;
  return { ...d, annots: { ...d.annots, [pageId]: list.filter((a) => a.id !== id) } };
}

/** Moves an annotation by a base-space delta. */
export function translateAnnot(a: Annot, dx: number, dy: number): Annot {
  const mv = (p: Pt) => ({ x: p.x + dx, y: p.y + dy });
  switch (a.kind) {
    case "ink":
      return { ...a, points: a.points.map(mv) };
    case "shape":
    case "whiteout":
    case "redact":
      return { ...a, a: mv(a.a), b: mv(a.b) };
    case "text":
    case "image":
      return { ...a, c: mv(a.c) };
  }
}

/**
 * Resizes from the bottom-right handle by a base-space delta. Upright items keep their aspect ratio
 * (text scales its font size); boxes and shapes move their second corner.
 */
export function resizeAnnot(a: Annot, dx: number, dy: number, min = 6): Annot {
  switch (a.kind) {
    case "shape":
    case "whiteout":
    case "redact":
      return { ...a, b: { x: a.b.x + dx, y: a.b.y + dy } };
    case "text":
    case "image": {
      const local = baseDeltaToLocal({ x: dx, y: dy }, a.rot);
      // Grow by the larger relative change, keep the top-left corner fixed.
      const s = Math.max(min / a.w, min / a.h, Math.max((a.w + local.x) / a.w, (a.h + local.y) / a.h));
      const w = a.w * s;
      const h = a.h * s;
      // Shift the centre by half the growth, expressed back in base space.
      const grow = { x: (w - a.w) / 2, y: (h - a.h) / 2 };
      const back = baseDeltaToLocal(grow, -a.rot);
      const c = { x: a.c.x + back.x, y: a.c.y + back.y };
      return a.kind === "text" ? { ...a, w, h, c, size: a.size * s } : { ...a, w, h, c };
    }
    case "ink":
      return a;
  }
}

/** Axis-aligned bounds in base space (for hit-testing and selection outlines). */
export function annotBounds(a: Annot): { x: number; y: number; w: number; h: number } {
  switch (a.kind) {
    case "ink": {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const p of a.points) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
      const pad = a.width / 2;
      return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
    }
    case "shape":
    case "whiteout":
    case "redact":
      return { x: Math.min(a.a.x, a.b.x), y: Math.min(a.a.y, a.b.y), w: Math.abs(a.b.x - a.a.x), h: Math.abs(a.b.y - a.a.y) };
    case "text":
    case "image": {
      const sw = a.rot % 180 === 0 ? a.w : a.h;
      const sh = a.rot % 180 === 0 ? a.h : a.w;
      return { x: a.c.x - sw / 2, y: a.c.y - sh / 2, w: sw, h: sh };
    }
  }
}

/** Topmost annotation under a base-space point (with a little slack for thin strokes). */
export function hitTest(list: Annot[], p: Pt, slack = 6): Annot | null {
  for (let i = list.length - 1; i >= 0; i--) {
    const b = annotBounds(list[i]);
    if (p.x >= b.x - slack && p.x <= b.x + b.w + slack && p.y >= b.y - slack && p.y <= b.y + b.h + slack) return list[i];
  }
  return null;
}

// ───────── Page edits ─────────

export function movePage(d: DocState, from: number, to: number): DocState {
  if (from === to || from < 0 || from >= d.pages.length) return d;
  const pages = d.pages.slice();
  const [p] = pages.splice(from, 1);
  pages.splice(Math.max(0, Math.min(pages.length, to)), 0, p);
  return { ...d, pages };
}
export function rotatePages(d: DocState, ids: string[], delta: 90 | -90 | 180): DocState {
  const set = new Set(ids);
  return { ...d, pages: d.pages.map((p) => (set.has(p.id) ? { ...p, rotate: ((((p.rotate + delta) % 360) + 360) % 360) as Rot } : p)) };
}
export function deletePages(d: DocState, ids: string[]): DocState {
  const set = new Set(ids);
  if (!d.pages.some((p) => set.has(p.id))) return d;
  const annots = { ...d.annots };
  for (const id of set) delete annots[id];
  return { pages: d.pages.filter((p) => !set.has(p.id)), annots };
}
/** Inserts pages after `afterIndex` (-1 = at the start). */
export function insertPages(d: DocState, afterIndex: number, pages: PageRef[], annots: Record<string, Annot[]> = {}): DocState {
  const at = Math.max(0, Math.min(d.pages.length, afterIndex + 1));
  return { pages: [...d.pages.slice(0, at), ...pages, ...d.pages.slice(at)], annots: { ...d.annots, ...annots } };
}
/** Duplicates a page (and its annotations) right after itself. `newId` makes ids for the copies. */
export function duplicatePage(d: DocState, id: string, newId: () => string): DocState {
  const i = d.pages.findIndex((p) => p.id === id);
  if (i === -1) return d;
  const copy = { ...d.pages[i], id: newId() };
  const annots = (d.annots[id] ?? []).map((a) => ({ ...a, id: newId() }));
  return insertPages(d, i, [copy], annots.length ? { [copy.id]: annots } : {});
}

/** True when the pages are exactly one source in its original order and nothing was removed (edit in place keeps forms, links and bookmarks). */
export function isIdentityLayout(pages: PageRef[], src: string, count: number): boolean {
  return pages.length === count && pages.every((p, i) => p.src === src && p.index === i);
}

export const hasAnnotations = (d: DocState) => Object.values(d.annots).some((l) => l.length > 0);
