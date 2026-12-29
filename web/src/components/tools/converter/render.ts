"use client";
import { loadPdfLib, toPdfBlob } from "@/components/tools/scanner/pdf";
import { canvasToBlob } from "@/lib/client/files";
import { codec } from "./codec-client";
import type { TracePreset } from "./codec-core";
import type { Decoded } from "./decode";
import { cropPixels, mmToPt, orientedSize, pdfPlacement, resizePlan, watermarkAnchor, type EditOptions, type PageSize, type Watermark } from "./edit";
import { OUT_FORMATS, type InFormat, type OutFormat } from "./formats";
import { findJpegExif, insertJpegExif, resetExifOrientation, writeIco } from "./writers";
import { normalizeHex } from "./logic";

/** Browser-side rendering: rotate → crop → resize → watermark, then encode. */

export type EditGeometry = Pick<EditOptions, "rotate" | "flipH" | "flipV" | "crop" | "resize" | "background" | "watermark">;

function newCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Draws the source upright (rotated/flipped). Returns the source itself when nothing changes. */
export function orient(src: Decoded, e: Pick<EditOptions, "rotate" | "flipH" | "flipV">, scale = 1): { source: CanvasImageSource; width: number; height: number; temp?: HTMLCanvasElement } {
  if (!e.rotate && !e.flipH && !e.flipV && scale === 1) return { source: src.source, width: src.width, height: src.height };
  const sw = Math.max(1, Math.round(src.width * scale));
  const sh = Math.max(1, Math.round(src.height * scale));
  const o = orientedSize(sw, sh, e.rotate);
  const c = newCanvas(o.w, o.h);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.translate(o.w / 2, o.h / 2);
  ctx.rotate((e.rotate * Math.PI) / 180);
  ctx.scale(e.flipH ? -1 : 1, e.flipV ? -1 : 1);
  ctx.drawImage(src.source, -sw / 2, -sh / 2, sw, sh);
  return { source: c, width: o.w, height: o.h, temp: c };
}

function drawWatermark(ctx: CanvasRenderingContext2D, cw: number, ch: number, wm: Watermark) {
  const text = wm.text.trim();
  if (!text) return;
  const px = Math.max(8, Math.round((Math.min(cw, ch) * wm.size) / 100));
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0.05, wm.opacity));
  ctx.font = `700 ${px}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = wm.color === "dark" ? "#0b0b0c" : "#ffffff";
  ctx.shadowColor = wm.color === "dark" ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.35)";
  ctx.shadowBlur = Math.round(px / 6);
  if (wm.pos === "tile") {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(text).width + px * 2.5;
    const th = px * 4;
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(-Math.PI / 6);
    const r = Math.hypot(cw, ch) / 2;
    for (let y = -r; y <= r; y += th) for (let x = -r; x <= r; x += tw) ctx.fillText(text, x + ((Math.round(y / th) % 2) * tw) / 2, y);
  } else {
    const a = watermarkAnchor(cw, ch, wm.pos, Math.round(px * 0.8));
    ctx.textAlign = a.align;
    ctx.textBaseline = a.baseline;
    ctx.fillText(text, a.x, a.y);
  }
  ctx.restore();
}

/**
 * Renders the edited image. `scale` < 1 makes a small preview with the same composition.
 * `opaque` fills transparent pixels with the background colour (JPG, BMP, PDF).
 */
export function renderEdited(src: Decoded, e: EditGeometry, opts: { opaque: boolean; scale?: number; full?: { width: number; height: number } }): HTMLCanvasElement {
  const scale = opts.scale ?? 1;
  // `full`: real image size when `src` is a downscaled stand-in (previews). Geometry is planned at full size.
  const fw = opts.full?.width ?? src.width;
  const fh = opts.full?.height ?? src.height;
  const k = src.width / fw;
  const o = orientedSize(fw, fh, e.rotate);
  const crop = cropPixels(o.w, o.h, e.crop);
  const plan = resizePlan(crop.w, crop.h, e.resize);
  const up = orient(src, e);
  const c = newCanvas(plan.cw * scale, plan.ch * scale);
  const ctx = c.getContext("2d")!;
  if (opts.opaque || plan.padded) {
    ctx.fillStyle = normalizeHex(e.background);
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(up.source, (crop.x + plan.sx) * k, (crop.y + plan.sy) * k, plan.sw * k, plan.sh * k, plan.dx * scale, plan.dy * scale, plan.dw * scale, plan.dh * scale);
  if (up.temp) up.temp.width = up.temp.height = 0;
  if (e.watermark) drawWatermark(ctx, c.width, c.height, e.watermark);
  return c;
}

/** Downscaled copy (long side ≤ edge) used for fast live previews. */
export function shrink(src: Decoded, edge: number): Decoded {
  const s = Math.min(1, edge / Math.max(src.width, src.height));
  if (s === 1) return { ...src, close: () => {} };
  const c = newCanvas(src.width * s, src.height * s);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src.source, 0, 0, c.width, c.height);
  return { source: c, width: c.width, height: c.height, close: () => void (c.width = c.height = 0) };
}

/** Step-down downscale (halving) for crisp small icons. */
function scaleDown(src: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  let cur = src;
  while (cur.width / 2 >= w && cur.height / 2 >= h) {
    const next = newCanvas(cur.width / 2, cur.height / 2);
    const ctx = next.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(cur, 0, 0, next.width, next.height);
    if (cur !== src) cur.width = cur.height = 0;
    cur = next;
  }
  const out = newCanvas(w, h);
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cur, 0, 0, w, h);
  if (cur !== src) cur.width = cur.height = 0;
  return out;
}

const pixels = (c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height);

export interface EncodeSettings {
  format: OutFormat;
  quality: number;
  stripMetadata: boolean;
  icoSizes: number[];
  trace: TracePreset;
  /** Original file (for copying EXIF when metadata is kept). */
  source?: { file: File; fmt: InFormat | null };
}

/** Encodes a rendered canvas to one file (everything except PDF). Returns the blob plus a note when something was adapted. */
export async function encodeCanvas(c: HTMLCanvasElement, s: EncodeSettings): Promise<{ blob: Blob; note?: string }> {
  const info = OUT_FORMATS[s.format];
  const q = Math.min(100, Math.max(1, s.quality));
  switch (s.format) {
    case "jpeg": {
      let blob = await canvasToBlob(c, "image/jpeg", q / 100);
      if (!s.stripMetadata && s.source?.fmt === "jpeg") {
        const exif = findJpegExif(new Uint8Array(await s.source.file.slice(0, 256 * 1024).arrayBuffer()));
        if (exif) blob = new Blob([insertJpegExif(new Uint8Array(await blob.arrayBuffer()), resetExifOrientation(exif)) as Uint8Array<ArrayBuffer>], { type: "image/jpeg" });
      }
      return { blob };
    }
    case "png":
      return { blob: await canvasToBlob(c, "image/png") };
    case "webp":
    case "avif": {
      // Native first (fast); jSquash wasm when the browser can't write this format.
      if (s.format === "webp") {
        const b = await canvasToBlob(c, info.mime, q / 100).catch(() => null);
        if (b && b.type === info.mime) return { blob: b };
      }
      const img = pixels(c);
      const buf = (await codec({ op: s.format, width: img.width, height: img.height, data: img.data, quality: q })) as ArrayBuffer;
      return { blob: new Blob([buf], { type: info.mime }) };
    }
    case "gif":
    case "bmp":
    case "tiff": {
      const img = pixels(c);
      const buf = (await codec({ op: s.format, width: img.width, height: img.height, data: img.data })) as ArrayBuffer;
      return { blob: new Blob([buf], { type: info.mime }), note: s.format === "gif" ? "GIF keeps up to 256 colours." : undefined };
    }
    case "ico": {
      const sizes = [...new Set(s.icoSizes.length ? s.icoSizes : [16, 32, 48, 256])].filter((n) => n >= 16 && n <= 256).sort((a, b) => a - b);
      // Square canvas, image centred with transparent padding.
      const side = Math.max(c.width, c.height);
      const sq = newCanvas(side, side);
      sq.getContext("2d")!.drawImage(c, Math.round((side - c.width) / 2), Math.round((side - c.height) / 2));
      const entries = [];
      for (const n of sizes) {
        const small = scaleDown(sq, n, n);
        entries.push({ size: n, png: new Uint8Array(await (await canvasToBlob(small, "image/png")).arrayBuffer()) });
        small.width = small.height = 0;
      }
      sq.width = sq.height = 0;
      return { blob: new Blob([writeIco(entries) as Uint8Array<ArrayBuffer>], { type: info.mime }), note: `Icon sizes: ${sizes.join(", ")} px` };
    }
    case "svg": {
      const long = Math.max(c.width, c.height);
      const s2 = Math.min(1, 1200 / long);
      const small = s2 < 1 ? scaleDown(c, Math.round(c.width * s2), Math.round(c.height * s2)) : c;
      const img = pixels(small);
      if (small !== c) small.width = small.height = 0;
      let svg = (await codec({ op: "trace", width: img.width, height: img.height, data: img.data, preset: s.trace })) as string;
      svg = svg.replace(/<svg\b/, `<svg width="${c.width}" height="${c.height}"`);
      return { blob: new Blob([svg], { type: info.mime }), note: "Traced to vector shapes — best for logos and flat art." };
    }
    case "pdf":
      throw new Error("PDF pages are built with buildPdf.");
  }
}

export interface PdfPart {
  bytes: Uint8Array;
  kind: "jpg" | "png";
  width: number;
  height: number;
}

/** One page image for a PDF (JPEG at the chosen quality; the canvas is already opaque). */
export async function pdfPart(c: HTMLCanvasElement, quality: number): Promise<PdfPart> {
  const blob = await canvasToBlob(c, "image/jpeg", Math.min(1, Math.max(0.3, quality / 100)));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: "jpg", width: c.width, height: c.height };
}

export async function buildPdf(parts: PdfPart[], size: PageSize, marginMm: number, title?: string): Promise<Blob> {
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.create();
  doc.setProducer("Snapdeft");
  doc.setCreator("Snapdeft image converter");
  if (title) doc.setTitle(title);
  for (const p of parts) {
    const img = p.kind === "png" ? await doc.embedPng(p.bytes) : await doc.embedJpg(p.bytes);
    const place = pdfPlacement(p.width, p.height, size, mmToPt(marginMm));
    const page = doc.addPage([place.pageW, place.pageH]);
    page.drawImage(img, { x: place.x, y: place.pageH - place.y - place.h, width: place.w, height: place.h });
  }
  return toPdfBlob(await doc.save({ useObjectStreams: true }));
}
