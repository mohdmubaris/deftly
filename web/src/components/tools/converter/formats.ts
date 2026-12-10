/** Input/output format knowledge for the image converter (pure, unit-tested). */

export type InFormat = "jpeg" | "png" | "webp" | "avif" | "gif" | "bmp" | "tiff" | "heic" | "svg" | "ico" | "pdf";

export const IN_LABELS: Record<InFormat, string> = {
  jpeg: "JPG",
  png: "PNG",
  webp: "WebP",
  avif: "AVIF",
  gif: "GIF",
  bmp: "BMP",
  tiff: "TIFF",
  heic: "HEIC",
  svg: "SVG",
  ico: "ICO",
  pdf: "PDF",
};

export const ACCEPT =
  "image/*,application/pdf,.pdf,.heic,.heif,.avif,.webp,.tif,.tiff,.bmp,.ico,.svg,.gif,.jpg,.jpeg,.png";

export type OutFormat = "jpeg" | "png" | "webp" | "avif" | "gif" | "bmp" | "tiff" | "ico" | "svg" | "pdf";

export interface OutInfo {
  mime: string;
  ext: string;
  label: string;
  /** Has a quality slider. */
  lossy: boolean;
  /** Can keep transparent pixels (otherwise the background colour fills them). */
  alpha: boolean;
  hint: string;
}

export const OUT_FORMATS: Record<OutFormat, OutInfo> = {
  jpeg: { mime: "image/jpeg", ext: "jpg", label: "JPG", lossy: true, alpha: false, hint: "Photos · works everywhere" },
  png: { mime: "image/png", ext: "png", label: "PNG", lossy: false, alpha: true, hint: "Sharp · keeps transparency" },
  webp: { mime: "image/webp", ext: "webp", label: "WebP", lossy: true, alpha: true, hint: "Small · great for websites" },
  avif: { mime: "image/avif", ext: "avif", label: "AVIF", lossy: true, alpha: true, hint: "Smallest · modern browsers" },
  gif: { mime: "image/gif", ext: "gif", label: "GIF", lossy: false, alpha: true, hint: "256 colours · still image" },
  bmp: { mime: "image/bmp", ext: "bmp", label: "BMP", lossy: false, alpha: false, hint: "Uncompressed · old apps" },
  tiff: { mime: "image/tiff", ext: "tif", label: "TIFF", lossy: false, alpha: true, hint: "Print & scanning" },
  ico: { mime: "image/x-icon", ext: "ico", label: "ICO", lossy: false, alpha: true, hint: "Favicons · 16–256 px" },
  svg: { mime: "image/svg+xml", ext: "svg", label: "SVG", lossy: false, alpha: true, hint: "Vector trace · logos" },
  pdf: { mime: "application/pdf", ext: "pdf", label: "PDF", lossy: true, alpha: false, hint: "One file or one per image" },
};

export const OUT_ORDER: OutFormat[] = ["jpeg", "png", "webp", "avif", "pdf", "svg", "ico", "gif", "tiff", "bmp"];

const EXT: Record<string, InFormat> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  jfif: "jpeg",
  png: "png",
  webp: "webp",
  avif: "avif",
  gif: "gif",
  bmp: "bmp",
  dib: "bmp",
  tif: "tiff",
  tiff: "tiff",
  heic: "heic",
  heif: "heic",
  hif: "heic",
  svg: "svg",
  ico: "ico",
  cur: "ico",
  pdf: "pdf",
};

const MIME: Record<string, InFormat> = {
  "image/jpeg": "jpeg",
  "image/pjpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "image/bmp": "bmp",
  "image/x-ms-bmp": "bmp",
  "image/tiff": "tiff",
  "image/heic": "heic",
  "image/heif": "heic",
  "image/heic-sequence": "heic",
  "image/heif-sequence": "heic",
  "image/svg+xml": "svg",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
  "application/pdf": "pdf",
};

const ascii = (b: Uint8Array, from: number, len: number) => String.fromCharCode(...b.subarray(from, from + len));

/** Reads the file's first bytes ("magic numbers"). `head` should be at least 64 bytes when available. */
export function sniffFormat(head: Uint8Array): InFormat | null {
  const b = head;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 8 && b[0] === 0x89 && ascii(b, 1, 3) === "PNG") return "png";
  if (b.length >= 6 && ascii(b, 0, 4) === "GIF8") return "gif";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (b.length >= 5 && ascii(b, 0, 5) === "%PDF-") return "pdf";
  if (b.length >= 4 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 0x2a))) return "tiff";
  if (b.length >= 6 && b[0] === 0 && b[1] === 0 && (b[2] === 1 || b[2] === 2) && b[3] === 0 && b[4] + b[5] > 0) return "ico";
  if (b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d && b.length >= 14) return "bmp";
  if (b.length >= 12 && ascii(b, 4, 4) === "ftyp") {
    const boxSize = (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3];
    const end = Math.min(b.length, boxSize > 8 ? boxSize : 32);
    const brands: string[] = [ascii(b, 8, 4)];
    for (let i = 16; i + 4 <= end; i += 4) brands.push(ascii(b, i, 4));
    if (brands.some((x) => x === "avif" || x === "avis")) return "avif";
    if (brands.some((x) => /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(x))) return "heic";
  }
  const text = ascii(b, 0, Math.min(b.length, 512)).replace(/^﻿/, "").trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(text)) return "svg";
  return null;
}

/** Best guess from the bytes, then the MIME type, then the file extension. */
export function detectFormat(file: { name: string; type: string }, head?: Uint8Array): InFormat | null {
  const sniffed = head ? sniffFormat(head) : null;
  if (sniffed) return sniffed;
  const byMime = MIME[file.type.toLowerCase()];
  if (byMime) return byMime;
  const ext = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return ext ? (EXT[ext] ?? null) : null;
}

/** Quick check from name/type only (used before reading bytes). */
export const looksSupported = (file: { name: string; type: string }) => detectFormat(file) !== null || file.type.startsWith("image/");

/**
 * Pixel size to rasterize an SVG at: its width/height (or viewBox), scaled up so the long side is at least
 * `minEdge` (vectors stay sharp) and capped at `maxEdge`.
 */
export function svgRasterSize(svgText: string, minEdge = 1024, maxEdge = 4096): { width: number; height: number } {
  const tag = svgText.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  const num = (attr: string) => {
    const m = tag.match(new RegExp(`\\s${attr}\\s*=\\s*["']\\s*([\\d.]+)\\s*(px)?\\s*["']`, "i"));
    return m ? Number(m[1]) : NaN;
  };
  let w = num("width");
  let h = num("height");
  const vb = tag.match(/viewBox\s*=\s*["']\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
  const vw = vb ? Number(vb[3]) : NaN;
  const vh = vb ? Number(vb[4]) : NaN;
  if (!(w > 0) && !(h > 0)) {
    w = vw;
    h = vh;
  } else if (!(w > 0)) w = vw > 0 && vh > 0 ? (h * vw) / vh : h;
  else if (!(h > 0)) h = vw > 0 && vh > 0 ? (w * vh) / vw : w;
  if (!(w > 0) || !(h > 0)) {
    w = minEdge;
    h = minEdge;
  }
  const long = Math.max(w, h);
  const scale = long < minEdge ? minEdge / long : long > maxEdge ? maxEdge / long : 1;
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

/**
 * Gives the root <svg> explicit width/height (some browsers can't draw size-less SVGs) and a viewBox
 * so the drawing scales to that size.
 */
export function sizeSvg(svgText: string, width: number, height: number): string {
  return svgText.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => {
    const num = (a: string) => attrs.match(new RegExp(`\\s${a}\\s*=\\s*["']\\s*([\\d.]+)`, "i"))?.[1];
    const hasViewBox = /\sviewBox\s*=/i.test(attrs);
    const ow = num("width");
    const oh = num("height");
    let rest = attrs.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, "");
    if (!hasViewBox && ow && oh) rest += ` viewBox="0 0 ${ow} ${oh}"`;
    return `<svg width="${width}" height="${height}"${rest}>`;
  });
}

/** "1-3, 5" →[1,2,3,5] (1-based, sorted, unique, within 1..total). Empty/"all" → every page. */
export function parsePageRange(spec: string, total: number): number[] {
  const s = spec.trim().toLowerCase();
  if (!s || s === "all" || s === "*") return Array.from({ length: total }, (_, i) => i + 1);
  const out = new Set<number>();
  for (const part of s.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)?\s*-\s*(\d+)?$/);
    if (m) {
      const a = m[1] ? Number(m[1]) : 1;
      const b = m[2] ? Number(m[2]) : total;
      for (let i = Math.max(1, Math.min(a, b)); i <= Math.min(total, Math.max(a, b)); i++) out.add(i);
    } else if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n >= 1 && n <= total) out.add(n);
    }
  }
  return [...out].sort((x, y) => x - y);
}
