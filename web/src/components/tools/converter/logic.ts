import type { ImagePreset } from "@/lib/utils/image-presets";
import { computeResize } from "@/lib/utils/image-presets";

/** Pure helpers for the image converter (unit-tested). */

export type OutFormat = "jpeg" | "png" | "webp";
export const OUT_FORMATS: Record<OutFormat, { mime: string; ext: string; label: string; lossy: boolean }> = {
  jpeg: { mime: "image/jpeg", ext: "jpg", label: "JPG", lossy: true },
  png: { mime: "image/png", ext: "png", label: "PNG", lossy: false },
  webp: { mime: "image/webp", ext: "webp", label: "WebP", lossy: true },
};

export const isHeic = (f: { name: string; type: string }) => /hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);

export const extForMime = (mime: string) => (mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg");

export interface CanvasPlan {
  cw: number;
  ch: number;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** true when the image doesn't cover the whole canvas (background shows). */
  padded: boolean;
}

/**
 * Where to draw the source on the output canvas.
 * - "original": unchanged size. "Max" presets (fit contain): shrink to fit, never enlarge.
 * - Fixed-size presets: "cover" crops the centre; "contain" fits the whole photo and pads with the background.
 */
export function planCanvas(srcW: number, srcH: number, preset: Pick<ImagePreset, "id" | "width" | "height" | "fit">, fit: "cover" | "contain"): CanvasPlan {
  const full = { sx: 0, sy: 0, sw: srcW, sh: srcH };
  if (preset.fit === "none" || !preset.width || !preset.height) return { ...full, cw: srcW, ch: srcH, dx: 0, dy: 0, dw: srcW, dh: srcH, padded: false };
  if (preset.fit === "contain") {
    const r = computeResize(srcW, srcH, preset);
    return { ...full, cw: r.dw, ch: r.dh, dx: 0, dy: 0, dw: r.dw, dh: r.dh, padded: false };
  }
  const tw = preset.width;
  const th = preset.height;
  if (fit === "cover") {
    const r = computeResize(srcW, srcH, { ...preset, fit: "cover" });
    return { sx: r.sx, sy: r.sy, sw: r.sw, sh: r.sh, cw: tw, ch: th, dx: 0, dy: 0, dw: tw, dh: th, padded: false };
  }
  const scale = Math.min(tw / srcW, th / srcH);
  const dw = Math.round(srcW * scale);
  const dh = Math.round(srcH * scale);
  return { ...full, cw: tw, ch: th, dx: Math.round((tw - dw) / 2), dy: Math.round((th - dh) / 2), dw, dh, padded: dw < tw || dh < th };
}

/** Accepts #rgb / #rrggbb, falls back to white. */
export function normalizeHex(v: string): string {
  const s = v.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  return "#ffffff";
}
