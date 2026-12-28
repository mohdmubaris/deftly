"use client";
import { bitmapSize, ctx2d, makeCanvas, releaseCanvas, type Bitmap } from "./canvas";
import { coverRect, type Ellipse, type Size } from "./geometry";
import {
  canvasSize,
  contactEllipse,
  dropShadowOffset,
  outlineOffsets,
  placeCutout,
  shadowBlurPx,
  type CanvasPresetId,
  type OutlineSettings,
  type ResolutionId,
  type ShadowSettings,
} from "./layout";
import type { Bounds } from "./mask";

export type BackdropSpec =
  | { kind: "transparent" }
  | { kind: "color"; color: string }
  | { kind: "gradient"; id: string }
  | { kind: "studio" }
  | { kind: "blur"; amount: number }
  | { kind: "image" }
  | { kind: "ai" };

/** Everything about the finished look — applied to every photo in the batch. */
export interface Look {
  backdrop: BackdropSpec;
  shadow: ShadowSettings;
  outline: OutlineSettings;
  canvas: CanvasPresetId;
  resolution: ResolutionId;
  padding: number;
  centre: boolean;
  custom: Size;
}

/* Backdrop presets are image content (drawn into the exported picture), so they carry literal colours. */
export const SOLID_COLORS = [
  { id: "white", label: "White", color: "#FFFFFF" },
  { id: "black", label: "Black", color: "#0B0B0C" },
  { id: "red", label: "Red", color: "#E5243B" },
  { id: "peach", label: "Peach", color: "#FFE6D8" },
  { id: "lavender", label: "Lavender", color: "#ECE6FF" },
  { id: "mint", label: "Mint", color: "#DDF5E6" },
  { id: "butter", label: "Butter", color: "#FFF2C7" },
  { id: "sky", label: "Sky", color: "#DDEBFF" },
  { id: "passport", label: "Passport blue", color: "#D9E6F2" },
] as const;

export const GRADIENTS = [
  { id: "peach", label: "Peach", stops: ["#FFF4EC", "#FFD2BC"] },
  { id: "lavender", label: "Lavender", stops: ["#F6F2FF", "#D8CCFF"] },
  { id: "mint", label: "Mint", stops: ["#EFFFF7", "#A6EACD"] },
  { id: "sky", label: "Sky", stops: ["#EEF6FF", "#A9CCFF"] },
  { id: "butter", label: "Butter", stops: ["#FFFBEA", "#FFE39A"] },
  { id: "dusk", label: "Dusk", stops: ["#FFE1E6", "#D8CCFF"] },
  { id: "midnight", label: "Midnight", stops: ["#0B0B0C", "#40101A"] },
] as const;

export const gradientCss = (id: string) => {
  const g = GRADIENTS.find((x) => x.id === id) ?? GRADIENTS[0];
  return `linear-gradient(135deg, ${g.stops.join(", ")})`;
};
export const STUDIO_CSS = "radial-gradient(circle at 50% 42%, #FCFCFD 0%, #EEEEF1 55%, #E1E1E6 100%)";

export interface RenderInput {
  original: Bitmap;
  /** The subject on transparency, aligned to the photo (any size with the photo's aspect ratio). */
  cutout: Bitmap | HTMLCanvasElement;
  /** The coordinate frame for bounds (photo size, capped). */
  work: Size;
  bounds: Bounds | null;
  look: Look;
  /** User's own backdrop photo or the AI-generated one. */
  backdropImage?: Bitmap | null;
  /** Preview: cap the long edge (geometry is scaled down uniformly). */
  maxSide?: number;
  /** JPEG: no transparency — transparent areas become white. */
  opaque?: boolean;
}

export const outputSizeFor = (look: Look, work: Size, bounds: Bounds | null): Size =>
  canvasSize(look.canvas, work, bounds, { resolution: look.resolution, padding: look.padding, custom: look.custom });

function frame(input: RenderInput) {
  const out = outputSizeFor(input.look, input.work, input.bounds);
  const k = input.maxSide ? Math.min(1, input.maxSide / Math.max(out.w, out.h)) : 1;
  const canvas = makeCanvas(out.w * k, out.h * k);
  const ctx = ctx2d(canvas);
  const sx = canvas.width / out.w;
  ctx.scale(sx, canvas.height / out.h);
  const place = placeCutout(input.look.canvas, out, input.work, input.bounds, input.look.padding, input.look.centre);
  return { out, canvas, ctx, place, k: sx };
}

const supportsFilter = (ctx: CanvasRenderingContext2D) => typeof (ctx as { filter?: unknown }).filter === "string";

function drawBlurred(ctx: CanvasRenderingContext2D, src: Bitmap, srcSize: Size, out: Size, canvasPx: number, amount: number) {
  const r = coverRect(srcSize.w, srcSize.h, out.w, out.h);
  if (supportsFilter(ctx)) {
    const blurPx = Math.max(2, Math.round(canvasPx * 0.006 * amount));
    const pad = (Math.max(out.w, out.h) / canvasPx) * blurPx * 2;
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    ctx.drawImage(src, r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2);
    ctx.restore();
    return;
  }
  const div = Math.max(4, amount * 5);
  const tiny = makeCanvas(Math.max(2, out.w / div), Math.max(2, out.h / div));
  const t = ctx2d(tiny);
  t.drawImage(src, (r.x / out.w) * tiny.width, (r.y / out.h) * tiny.height, (r.w / out.w) * tiny.width, (r.h / out.h) * tiny.height);
  ctx.drawImage(tiny, 0, 0, out.w, out.h);
  releaseCanvas(tiny);
}

function drawBackdrop(ctx: CanvasRenderingContext2D, input: RenderInput, out: Size, canvasPx: number) {
  const b = input.look.backdrop;
  const fill = (style: string | CanvasGradient) => {
    ctx.fillStyle = style;
    ctx.fillRect(0, 0, out.w, out.h);
  };
  if (input.opaque) fill("#FFFFFF");
  switch (b.kind) {
    case "transparent":
      return;
    case "color":
      return fill(b.color);
    case "gradient": {
      const g = GRADIENTS.find((x) => x.id === b.id) ?? GRADIENTS[0];
      const lg = ctx.createLinearGradient(0, 0, out.w, out.h);
      g.stops.forEach((c, i) => lg.addColorStop(i / (g.stops.length - 1), c));
      return fill(lg);
    }
    case "studio": {
      const rg = ctx.createRadialGradient(out.w / 2, out.h * 0.42, 0, out.w / 2, out.h * 0.42, Math.max(out.w, out.h) * 0.75);
      rg.addColorStop(0, "#FCFCFD");
      rg.addColorStop(0.55, "#EEEEF1");
      rg.addColorStop(1, "#E1E1E6");
      return fill(rg);
    }
    case "blur":
      fill("#FFFFFF");
      return drawBlurred(ctx, input.original, input.work, out, canvasPx, b.amount);
    case "image":
    case "ai": {
      if (!input.backdropImage) return;
      const s = bitmapSize(input.backdropImage);
      const r = coverRect(s.w, s.h, out.w, out.h);
      ctx.drawImage(input.backdropImage, r.x, r.y, r.w, r.h);
      return;
    }
  }
}

/** Soft ground shadow: a wide faint ellipse plus a tighter, darker core. */
function drawContact(ctx: CanvasRenderingContext2D, e: Ellipse, opacity: number) {
  const blob = (rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(e.cx, e.cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.5, `rgba(0,0,0,${alpha * 0.45})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  const k = opacity / 0.35;
  blob(e.rx * 1.1, e.ry * 1.6, Math.min(1, 0.16 * k));
  blob(e.rx * 0.62, e.ry * 0.7, Math.min(1, 0.3 * k));
}

/** Silhouette of the cut-out filled with one colour. */
function silhouette(src: Bitmap | HTMLCanvasElement, color: string): HTMLCanvasElement {
  const s = src instanceof HTMLCanvasElement ? { w: src.width, h: src.height } : bitmapSize(src);
  const c = makeCanvas(s.w, s.h);
  const ctx = ctx2d(c);
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, s.w, s.h);
  return c;
}

/** The finished image: backdrop → shadow → outline → subject. */
export function renderComposite(input: RenderInput): HTMLCanvasElement {
  const { out, canvas, ctx, place, k } = frame(input);
  const { look } = input;
  drawBackdrop(ctx, input, out, Math.max(canvas.width, canvas.height));
  const dw = input.work.w * place.scale;
  const dh = input.work.h * place.scale;
  const subjectLong = Math.max(place.subject.w, place.subject.h);

  const outlinePx = look.outline.on ? (look.outline.width / 1000) * Math.max(out.w, out.h) : 0;
  const outline = outlinePx > 0 ? silhouette(input.cutout, look.outline.color) : null;
  const drawShape = (dx: number) => {
    if (outline) for (const [ox, oy] of outlineOffsets(outlinePx)) ctx.drawImage(outline, place.x + ox + dx, place.y + oy, dw, dh);
    ctx.drawImage(input.cutout, place.x + dx, place.y, dw, dh);
  };

  if (look.shadow.kind === "contact" && input.bounds) drawContact(ctx, contactEllipse(place.subject, look.shadow), look.shadow.opacity);
  if (look.shadow.kind === "drop" && look.shadow.opacity > 0) {
    const { dx, dy } = dropShadowOffset(look.shadow.angle, look.shadow.distance, subjectLong);
    // Draw the shape far off-canvas and throw only its shadow back in (works without ctx.filter).
    const far = out.w + out.h + subjectLong * 2;
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${look.shadow.opacity})`;
    ctx.shadowBlur = shadowBlurPx(look.shadow.blur, subjectLong) * k;
    ctx.shadowOffsetX = (far + dx) * k;
    ctx.shadowOffsetY = dy * k;
    drawShape(-far);
    ctx.restore();
  }
  drawShape(0);
  if (outline) releaseCanvas(outline);
  return canvas;
}

/** The original photo in exactly the same framing — the "before" side of the comparison. */
export function renderBefore(input: RenderInput): HTMLCanvasElement {
  const { out, canvas, ctx, place } = frame(input);
  ctx.fillStyle = "#EDEBEB";
  ctx.fillRect(0, 0, out.w, out.h);
  ctx.drawImage(input.original, place.x, place.y, input.work.w * place.scale, input.work.h * place.scale);
  return canvas;
}
