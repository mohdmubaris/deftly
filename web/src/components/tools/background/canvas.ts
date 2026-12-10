"use client";
import type { Size } from "./geometry";
import { boundsOf, scaleBounds, type Bounds } from "./mask";

/** Anything we can draw: decoded with createImageBitmap where possible, <img> otherwise. */
export type Bitmap = ImageBitmap | HTMLImageElement;

export function bitmapSize(b: Bitmap): Size {
  return typeof HTMLImageElement !== "undefined" && b instanceof HTMLImageElement ? { w: b.naturalWidth, h: b.naturalHeight } : { w: b.width, h: b.height };
}

const HEIC = /\.(heic|heif)$|image\/hei[cf]/i;

/** Decodes a photo (EXIF orientation applied). Throws a friendly message when the browser can't. */
export async function decodeImage(blob: Blob, name = ""): Promise<Bitmap> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch {
      /* fall back to <img> (older Safari) */
    }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  try {
    await img.decode();
    return img;
  } catch {
    URL.revokeObjectURL(url);
    throw new Error(
      HEIC.test(`${name} ${blob.type}`)
        ? "HEIC photos can't be opened in this browser. Convert it to JPG with the Image Converter first."
        : "That image couldn't be opened. Try a JPG, PNG or WebP.",
    );
  }
}

/** Frees a decoded bitmap (ImageBitmap memory, or the <img>'s object URL). */
export function closeBitmap(b: Bitmap | null | undefined) {
  if (!b) return;
  if (typeof ImageBitmap !== "undefined" && b instanceof ImageBitmap) b.close();
  else if (b instanceof HTMLImageElement && b.src.startsWith("blob:")) URL.revokeObjectURL(b.src);
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext("2d", { willReadFrequently: false });
  if (!ctx) throw new Error("Your browser couldn't create an image canvas.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

/** Lets the browser reclaim a big canvas straight away. */
export function releaseCanvas(c: HTMLCanvasElement) {
  c.width = 0;
  c.height = 0;
}

/** Bounding box of the visible (non-transparent) pixels, in `frame` coordinates. */
export function measureBounds(cutout: Bitmap, frame: Size): Bounds | null {
  const { w, h } = bitmapSize(cutout);
  const s = Math.min(1, 512 / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * s));
  const sh = Math.max(1, Math.round(h * s));
  const c = makeCanvas(sw, sh);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(cutout, 0, 0, sw, sh);
  const b = boundsOf(ctx.getImageData(0, 0, sw, sh).data, sw, sh, 24, 4, 3);
  releaseCanvas(c);
  return b ? scaleBounds(b, frame.w / sw, frame.h / sh) : null;
}

/** Small PNG thumbnail (object URL) for the batch strip. */
export async function thumbnailUrl(src: Bitmap, max = 240): Promise<string> {
  const { w, h } = bitmapSize(src);
  const s = Math.min(1, max / Math.max(w, h));
  const c = makeCanvas(w * s, h * s);
  ctx2d(c).drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't create a preview."))), "image/png"));
  releaseCanvas(c);
  return URL.createObjectURL(blob);
}

export function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64.replace(/^data:[^,]+,/, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

/** Transparent-area checkerboard (CSS), theme-aware. */
export const CHECKER_STYLE = {
  backgroundImage: "conic-gradient(var(--surface-2) 25%, var(--surface) 0 50%, var(--surface-2) 0 75%, var(--surface) 0)",
  backgroundSize: "18px 18px",
} as const;
