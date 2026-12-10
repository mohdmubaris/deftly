/** Pure layout maths for the background remover (no DOM — unit tested in node). */
import { safeFileName } from "@/lib/utils/format";
import type { Bounds } from "./mask";

export type OutputSizeId = "original" | "1080" | "2000";
export type Layout = "keep" | "product";
export type AiSize = "1024x1024" | "1024x1536" | "1536x1024";

/** Photos are processed at most this big on the long edge (keeps memory sane on phones). */
export const MAX_SIDE = 4096;
/** The remove-background endpoint's own cap, on top of the admin's maxUploadMb. */
export const REMOTE_MAX_MB = 12;

export const OUTPUT_SIZES: { id: OutputSizeId; label: string; hint: string }[] = [
  { id: "original", label: "Original", hint: "Same size as your photo" },
  { id: "1080", label: "1080 × 1080", hint: "Instagram & WhatsApp" },
  { id: "2000", label: "2000 × 2000", hint: "Marketplace listings" },
];

export interface Size {
  w: number;
  h: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Ellipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}
/** Where the (full-frame) cut-out is drawn: top-left + uniform scale, plus an optional contact shadow. */
export interface Placement {
  x: number;
  y: number;
  scale: number;
  shadow: Ellipse | null;
}

/** Scales down (never up) so the long edge is at most `max`. */
export function fitWithin(w: number, h: number, max: number): Size {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

/** Final canvas size for a given output preset. Product shots are always square. */
export function outputDims(size: OutputSizeId, layout: Layout, srcW: number, srcH: number): Size {
  if (size === "1080") return { w: 1080, h: 1080 };
  if (size === "2000") return { w: 2000, h: 2000 };
  if (layout === "product") {
    const side = Math.min(MAX_SIDE, Math.max(srcW, srcH));
    return { w: side, h: side };
  }
  return { w: srcW, h: srcH };
}

/** Largest rect with the source's aspect ratio that fits inside the destination, centred. */
export function containRect(sw: number, sh: number, dw: number, dh: number): Rect {
  const s = Math.min(dw / sw, dh / sh);
  const w = sw * s;
  const h = sh * s;
  return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
}

/** Smallest rect with the source's aspect ratio that covers the destination, centred. */
export function coverRect(sw: number, sh: number, dw: number, dh: number): Rect {
  const s = Math.max(dw / sw, dh / sh);
  const w = sw * s;
  const h = sh * s;
  return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
}

/**
 * Where to draw the cut-out.
 * - keep: the whole photo is contained in the canvas (unchanged framing for "Original").
 * - product: the subject's bounding box is scaled to fit inside the padded square and centred,
 *   with a soft contact shadow ellipse under its base.
 */
export function placeSubject(layout: Layout, srcW: number, srcH: number, outW: number, outH: number, bounds: Bounds | null, padding = 0.12): Placement {
  if (layout === "keep" || !bounds || bounds.w <= 0 || bounds.h <= 0) {
    const r = containRect(srcW, srcH, outW, outH);
    return { x: r.x, y: r.y, scale: r.w / srcW, shadow: null };
  }
  const availW = outW * (1 - 2 * padding);
  const availH = outH * (1 - 2 * padding);
  const scale = Math.min(availW / bounds.w, availH / bounds.h);
  const dw = bounds.w * scale;
  const dh = bounds.h * scale;
  const dx = (outW - dw) / 2;
  const dy = (outH - dh) / 2;
  const shadow: Ellipse = {
    cx: dx + dw / 2,
    cy: dy + dh - dh * 0.01,
    rx: dw * 0.46,
    ry: Math.max(outH * 0.01, Math.min(dh * 0.05, dw * 0.09)),
  };
  return { x: dx - bounds.x * scale, y: dy - bounds.y * scale, scale, shadow };
}

/** Picks the generate-background size closest to the output's aspect ratio. */
export function aiSizeFor(w: number, h: number): AiSize {
  const r = w / h;
  if (r >= 1.2) return "1536x1024";
  if (r <= 1 / 1.2) return "1024x1536";
  return "1024x1024";
}

export type ResultKind = "cutout" | "product" | "background" | "ai-background";

export function resultKind(layout: Layout, backdrop: string): ResultKind {
  if (backdrop === "ai") return "ai-background";
  if (layout === "product") return "product";
  return backdrop === "transparent" ? "cutout" : "background";
}

/** "IMG 0042.HEIC.jpg" + product + png → "IMG 0042.HEIC-product.png" */
export function outputName(original: string, kind: ResultKind, ext: "png" | "jpg"): string {
  const base = safeFileName(original.replace(/\.[^./\\]+$/, ""), "photo");
  return `${base}-${kind}.${ext}`;
}

/** Makes names unique inside a zip: a.png, a.png → a.png, a (2).png */
export function uniqueNames(names: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const key = n.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return n;
    const dot = n.lastIndexOf(".");
    const candidate = dot > 0 ? `${n.slice(0, dot)} (${count})${n.slice(dot)}` : `${n} (${count})`;
    seen.set(candidate.toLowerCase(), 1);
    return candidate;
  });
}

/** Byte cap for sending a photo to the AI remover. */
export const remoteMaxBytes = (maxUploadMb: number) => Math.min(maxUploadMb, REMOTE_MAX_MB) * 1024 * 1024;

/** The AI endpoint accepts JPEG, PNG and WebP only. */
export const remoteAcceptsType = (type: string) => /^image\/(jpeg|png|webp)$/.test(type);
