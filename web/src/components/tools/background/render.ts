"use client";
import { ctx2d, makeCanvas, releaseCanvas, bitmapSize, type Bitmap } from "./canvas";
import { coverRect, outputDims, placeSubject, type Ellipse, type Layout, type OutputSizeId, type Size } from "./geometry";
import type { Bounds } from "./mask";

export type BackdropSpec =
  | { kind: "transparent" }
  | { kind: "color"; color: string }
  | { kind: "gradient"; id: string }
  | { kind: "studio" }
  | { kind: "blur" }
  | { kind: "ai" };

export interface Look {
  layout: Layout;
  backdrop: BackdropSpec;
  shadow: boolean;
}

export const BRAND_RED = "#E5243B";
export const SOLID_COLORS = [
  { id: "white", label: "White", color: "#FFFFFF" },
  { id: "black", label: "Black", color: "#0B0B0C" },
  { id: "red", label: "Brand red", color: BRAND_RED },
] as const;

export const GRADIENTS = [
  { id: "crimson", label: "Crimson", stops: ["#7A0A16", "#E5243B", "#FF8A92"] },
  { id: "blush", label: "Blush", stops: ["#FFF3F4", "#FFC2C8"] },
  { id: "midnight", label: "Midnight", stops: ["#0B0B0C", "#40101A"] },
  { id: "sky", label: "Sky", stops: ["#EEF6FF", "#A9CCFF"] },
  { id: "mint", label: "Mint", stops: ["#EFFFF7", "#A6EACD"] },
  { id: "sand", label: "Sand", stops: ["#FFF9EF", "#E9D0A8"] },
] as const;

export const gradientCss = (id: string) => {
  const g = GRADIENTS.find((x) => x.id === id) ?? GRADIENTS[0];
  return `linear-gradient(135deg, ${g.stops.join(", ")})`;
};
export const STUDIO_CSS = "radial-gradient(circle at 50% 42%, #FCFCFD 0%, #EEEEF1 55%, #E1E1E6 100%)";

export interface RenderInput {
  original: Bitmap;
  cutout: Bitmap;
  /** The coordinate frame the photo/cut-out are drawn in (photo size, capped). */
  work: Size;
  bounds: Bounds | null;
  look: Look;
  size: OutputSizeId;
  aiImage?: Bitmap | null;
  /** Preview: cap the long edge (output geometry is scaled down uniformly). */
  maxSide?: number;
  /** JPG: no transparency — transparent areas become white. */
  opaque?: boolean;
}

function frame(input: RenderInput) {
  const out = outputDims(input.size, input.look.layout, input.work.w, input.work.h);
  const k = input.maxSide ? Math.min(1, input.maxSide / Math.max(out.w, out.h)) : 1;
  const canvas = makeCanvas(out.w * k, out.h * k);
  const ctx = ctx2d(canvas);
  ctx.scale(canvas.width / out.w, canvas.height / out.h);
  const place = placeSubject(input.look.layout, input.work.w, input.work.h, out.w, out.h, input.bounds);
  return { out, canvas, ctx, place };
}

const supportsFilter = (ctx: CanvasRenderingContext2D) => typeof (ctx as { filter?: unknown }).filter === "string";

function drawBlurred(ctx: CanvasRenderingContext2D, src: Bitmap, srcSize: Size, out: Size, canvasPx: number) {
  const r = coverRect(srcSize.w, srcSize.h, out.w, out.h);
  if (supportsFilter(ctx)) {
    const blurPx = Math.max(4, Math.round(canvasPx * 0.03));
    // Draw oversized so the blur's soft edge falls outside the canvas.
    const pad = (Math.max(out.w, out.h) / canvasPx) * blurPx * 2;
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    ctx.drawImage(src, r.x - pad, r.y - pad, r.w + pad * 2, r.h + pad * 2);
    ctx.restore();
    return;
  }
  // Fallback: downscale hard, then upscale smoothly.
  const tiny = makeCanvas(Math.max(2, out.w / 28), Math.max(2, out.h / 28));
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
      return drawBlurred(ctx, input.original, input.work, out, canvasPx);
    case "ai": {
      if (!input.aiImage) return;
      const s = bitmapSize(input.aiImage);
      const r = coverRect(s.w, s.h, out.w, out.h);
      ctx.drawImage(input.aiImage, r.x, r.y, r.w, r.h);
      return;
    }
  }
}

/** Soft contact shadow: a wide faint ellipse plus a tighter, darker core. */
function drawShadow(ctx: CanvasRenderingContext2D, e: Ellipse) {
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
  blob(e.rx * 1.1, e.ry * 1.6, 0.16);
  blob(e.rx * 0.62, e.ry * 0.7, 0.3);
}

/** The finished image: backdrop → shadow → subject. */
export function renderComposite(input: RenderInput): HTMLCanvasElement {
  const { out, canvas, ctx, place } = frame(input);
  drawBackdrop(ctx, input, out, Math.max(canvas.width, canvas.height));
  if (input.look.shadow && place.shadow) drawShadow(ctx, place.shadow);
  ctx.drawImage(input.cutout, place.x, place.y, input.work.w * place.scale, input.work.h * place.scale);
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
