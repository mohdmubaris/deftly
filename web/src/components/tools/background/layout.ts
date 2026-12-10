/** Pure layout maths for the editor: canvas presets, subject placement, shadows, outlines (unit tested). */
import { MAX_SIDE, type Ellipse, type Size } from "./geometry";
import type { Bounds } from "./mask";

export type CanvasPresetId = "original" | "subject" | "square" | "portrait" | "story" | "wide" | "passport" | "custom";
export type ResolutionId = "full" | "2000" | "1080";

export const CANVAS_PRESETS: { id: CanvasPresetId; label: string; hint: string; ratio?: readonly [number, number] }[] = [
  { id: "original", label: "Original", hint: "Same framing as your photo" },
  { id: "subject", label: "Crop to subject", hint: "Tight around the subject, with padding" },
  { id: "square", label: "1:1", hint: "Marketplaces — Amazon, eBay, Etsy, Shopify", ratio: [1, 1] },
  { id: "portrait", label: "4:5", hint: "Instagram feed", ratio: [4, 5] },
  { id: "story", label: "9:16", hint: "Stories, Reels & TikTok", ratio: [9, 16] },
  { id: "wide", label: "16:9", hint: "YouTube thumbnails & slides", ratio: [16, 9] },
  { id: "passport", label: "Passport", hint: "35 × 45 mm photo — check your country's rules", ratio: [35, 45] },
  { id: "custom", label: "Custom", hint: "Any size you like" },
];

export const RESOLUTIONS: { id: ResolutionId; label: string; long: number | null }[] = [
  { id: "full", label: "Full size", long: null },
  { id: "2000", label: "2000 px", long: 2000 },
  { id: "1080", label: "1080 px", long: 1080 },
];

/** Passport photos at 600 dpi: 35 × 45 mm → 827 × 1063 px. */
export const PASSPORT_PX: Size = { w: 827, h: 1063 };

export interface CanvasOptions {
  resolution: ResolutionId;
  /** Space around the subject, as a share of the canvas short side (0..0.4). */
  padding: number;
  custom?: Size;
}

const clampSide = (v: number) => Math.max(16, Math.min(MAX_SIDE, Math.round(v)));

/** Scales a size so its long side is `long` (or caps at MAX_SIDE for full size). */
function toLongSide(s: Size, long: number | null): Size {
  const target = long ?? Math.min(MAX_SIDE, Math.max(s.w, s.h));
  const k = target / Math.max(s.w, s.h);
  return { w: clampSide(s.w * k), h: clampSide(s.h * k) };
}

const subjectBox = (work: Size, bounds: Bounds | null): Bounds => (bounds && bounds.w > 0 && bounds.h > 0 ? bounds : { x: 0, y: 0, w: work.w, h: work.h });

/** Final canvas size for a preset. */
export function canvasSize(preset: CanvasPresetId, work: Size, bounds: Bounds | null, opts: CanvasOptions): Size {
  const long = RESOLUTIONS.find((r) => r.id === opts.resolution)?.long ?? null;
  const pad = Math.min(0.4, Math.max(0, opts.padding));
  const b = subjectBox(work, bounds);
  switch (preset) {
    case "original":
      return toLongSide(work, long ?? Math.max(work.w, work.h));
    case "custom": {
      const c = opts.custom ?? work;
      return { w: clampSide(c.w), h: clampSide(c.h) };
    }
    case "subject": {
      const m = pad * Math.max(b.w, b.h);
      const natural = { w: b.w + 2 * m, h: b.h + 2 * m };
      return toLongSide(natural, long ?? Math.max(natural.w, natural.h));
    }
    case "passport":
      if (opts.resolution === "full") return { ...PASSPORT_PX };
    // falls through
    default: {
      const ratio = CANVAS_PRESETS.find((p) => p.id === preset)?.ratio ?? [1, 1];
      const r = ratio[0] / ratio[1];
      if (long) return r >= 1 ? { w: long, h: clampSide(long / r) } : { w: clampSide(long * r), h: long };
      // Full size: just big enough to hold the subject at its natural size, plus padding.
      const inner = 1 - 2 * pad;
      const needW = b.w / inner;
      const needH = b.h / inner;
      const w = Math.max(needW, needH * r);
      return toLongSide({ w, h: w / r }, Math.min(MAX_SIDE, Math.max(w, w / r)));
    }
  }
}

/** Where the full-frame cut-out (work-sized) is drawn on the canvas. */
export interface CutoutPlacement {
  x: number;
  y: number;
  scale: number;
  /** The subject's box on the canvas. */
  subject: Bounds;
}

export function placeCutout(preset: CanvasPresetId, canvas: Size, work: Size, bounds: Bounds | null, padding: number, centre: boolean): CutoutPlacement {
  const b = subjectBox(work, bounds);
  if (preset === "original") {
    const scale = canvas.w / work.w;
    let x = 0;
    let y = 0;
    if (centre && bounds) {
      x = canvas.w / 2 - (b.x + b.w / 2) * scale;
      y = canvas.h / 2 - (b.y + b.h / 2) * scale;
    }
    return { x, y, scale, subject: { x: x + b.x * scale, y: y + b.y * scale, w: b.w * scale, h: b.h * scale } };
  }
  const m = Math.min(0.4, Math.max(0, padding)) * Math.min(canvas.w, canvas.h);
  const availW = Math.max(1, canvas.w - 2 * m);
  const availH = Math.max(1, canvas.h - 2 * m);
  const scale = Math.min(availW / b.w, availH / b.h);
  const sw = b.w * scale;
  const sh = b.h * scale;
  const sx = (canvas.w - sw) / 2;
  // Passport photos sit a little higher (head room above, shoulders at the bottom edge).
  const sy = preset === "passport" ? Math.max(m, canvas.h - m - sh) : (canvas.h - sh) / 2;
  return { x: sx - b.x * scale, y: sy - b.y * scale, scale, subject: { x: sx, y: sy, w: sw, h: sh } };
}

// ───────────── shadows ─────────────

export type ShadowKind = "none" | "drop" | "contact";
export interface ShadowSettings {
  kind: ShadowKind;
  /** Light direction the shadow falls towards, degrees: 0 = right, 90 = down. */
  angle: number;
  /** Offset as % of the subject's long side (0..30). */
  distance: number;
  /** Softness as % of the subject's long side (0..30). */
  blur: number;
  /** 0..1 */
  opacity: number;
}

export const DEFAULT_SHADOW: ShadowSettings = { kind: "none", angle: 60, distance: 4, blur: 6, opacity: 0.35 };

/** Drop-shadow offset in canvas pixels. */
export function dropShadowOffset(angleDeg: number, distancePct: number, subjectLong: number): { dx: number; dy: number } {
  const d = (Math.max(0, distancePct) / 100) * subjectLong;
  const rad = (angleDeg * Math.PI) / 180;
  const round = (v: number) => Math.round(v * 1000) / 1000 || 0;
  return { dx: round(Math.cos(rad) * d), dy: round(Math.sin(rad) * d) };
}

/** Canvas shadowBlur (≈ 2σ) in pixels. */
export const shadowBlurPx = (blurPct: number, subjectLong: number) => Math.max(0, (blurPct / 100) * subjectLong);

/** Ground shadow under the subject's base; the angle leans it sideways a little. */
export function contactEllipse(subject: Bounds, s: Pick<ShadowSettings, "angle" | "distance" | "blur">): Ellipse {
  const lean = Math.cos((s.angle * Math.PI) / 180) * (s.distance / 100) * subject.w;
  return {
    cx: subject.x + subject.w / 2 + lean,
    cy: subject.y + subject.h - subject.h * 0.01,
    rx: subject.w * 0.46 * (1 + s.blur / 100),
    ry: Math.max(2, Math.min(subject.h * 0.05, subject.w * 0.09)) * (1 + s.blur / 50),
  };
}

// ───────────── outline (sticker) ─────────────

export interface OutlineSettings {
  on: boolean;
  color: string;
  /** Thickness as ‰ of the canvas long side (1..40). */
  width: number;
}
export const DEFAULT_OUTLINE: OutlineSettings = { on: false, color: "#FFFFFF", width: 12 };

/** Offsets (two rings) for stamping a silhouette to build a solid outline of `px` thickness. */
export function outlineOffsets(px: number): [number, number][] {
  if (px <= 0) return [];
  const out: [number, number][] = [];
  for (const r of px > 3 ? [px, px / 2] : [px]) {
    const steps = Math.max(8, Math.min(64, Math.ceil((2 * Math.PI * r) / 2)));
    for (let k = 0; k < steps; k++) {
      const t = (k / steps) * Math.PI * 2;
      out.push([Math.cos(t) * r, Math.sin(t) * r]);
    }
  }
  return out;
}
