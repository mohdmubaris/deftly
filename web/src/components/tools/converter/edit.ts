/** Edit options and the geometry behind them (pure, unit-tested). */

export type Rotation = 0 | 90 | 180 | 270;

export type CropSpec =
  | { mode: "none" }
  /** Fixed aspect ratio (w / h). cx, cy: centre as a fraction of the image; k: 0..1 of the largest box that fits. */
  | { mode: "ratio"; ratio: number; cx: number; cy: number; k: number }
  /** Free rectangle as fractions of the image. */
  | { mode: "free"; x: number; y: number; w: number; h: number };

export type ResizeSpec =
  | { mode: "none" }
  | { mode: "px"; width: number | null; height: number | null }
  | { mode: "percent"; percent: number }
  | { mode: "longest"; px: number }
  | { mode: "preset"; id: string; fit: "cover" | "contain" };

export type WatermarkPos = "tl" | "tc" | "tr" | "ml" | "c" | "mr" | "bl" | "bc" | "br" | "tile";

export interface Watermark {
  text: string;
  pos: WatermarkPos;
  /** 0..1 */
  opacity: number;
  /** Font size as a % of the image's shorter side. */
  size: number;
  color: "light" | "dark";
}

export interface EditOptions {
  rotate: Rotation;
  flipH: boolean;
  flipV: boolean;
  crop: CropSpec;
  resize: ResizeSpec;
  /** 1..100 for lossy formats. */
  quality: number;
  stripMetadata: boolean;
  /** Fills transparent areas for formats without alpha, and padding. */
  background: string;
  watermark: Watermark | null;
  /** e.g. "{name}-{n}" */
  rename: string;
}

export const DEFAULT_EDIT: EditOptions = {
  rotate: 0,
  flipH: false,
  flipV: false,
  crop: { mode: "none" },
  resize: { mode: "none" },
  quality: 85,
  stripMetadata: true,
  background: "#ffffff",
  watermark: null,
  rename: "{name}",
};

export interface SizePreset {
  id: string;
  label: string;
  width: number;
  height: number;
  /** Default fit; "max" presets only shrink. */
  kind: "exact" | "max";
}

/** 35 × 45 mm at 300 dpi → 413 × 531 px. */
const mm = (v: number) => Math.round((v / 25.4) * 300);

export const SIZE_PRESETS: SizePreset[] = [
  { id: "ig-post", label: "Instagram post · 1080×1080", width: 1080, height: 1080, kind: "exact" },
  { id: "ig-portrait", label: "Instagram portrait · 1080×1350", width: 1080, height: 1350, kind: "exact" },
  { id: "story", label: "Story / Reel · 1080×1920", width: 1080, height: 1920, kind: "exact" },
  { id: "wa-dp", label: "WhatsApp profile · 640×640", width: 640, height: 640, kind: "exact" },
  { id: "wa-share", label: "WhatsApp share · max 1600 px", width: 1600, height: 1600, kind: "max" },
  { id: "passport", label: "Passport photo · 35×45 mm", width: mm(35), height: mm(45), kind: "exact" },
  { id: "us-passport", label: "US passport · 2×2 in", width: 600, height: 600, kind: "exact" },
  { id: "yt-thumb", label: "YouTube thumbnail · 1280×720", width: 1280, height: 720, kind: "exact" },
  { id: "x-header", label: "X / Twitter header · 1500×500", width: 1500, height: 500, kind: "exact" },
  { id: "linkedin", label: "LinkedIn post · 1200×627", width: 1200, height: 627, kind: "exact" },
  { id: "hd", label: "Full HD · max 1920 px", width: 1920, height: 1920, kind: "max" },
  { id: "email", label: "Email friendly · max 1280 px", width: 1280, height: 1280, kind: "max" },
];

export const CROP_RATIOS: { id: string; label: string; ratio: number | null }[] = [
  { id: "none", label: "No crop", ratio: null },
  { id: "free", label: "Free", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "custom", label: "Custom", ratio: null },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Size after rotation. */
export const orientedSize = (w: number, h: number, rotate: Rotation) => (rotate % 180 === 0 ? { w, h } : { w: h, h: w });

export interface PxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Largest box of `ratio` (w/h) that fits in w × h. */
export function maxBox(w: number, h: number, ratio: number) {
  return w / h > ratio ? { w: h * ratio, h } : { w, h: w / ratio };
}

/** Crop rectangle in pixels for an image of w × h (already rotated). Always inside the image, at least 1 px. */
export function cropPixels(w: number, h: number, crop: CropSpec): PxRect {
  if (crop.mode === "none") return { x: 0, y: 0, w, h };
  if (crop.mode === "free") {
    const x = clamp(crop.x, 0, 1);
    const y = clamp(crop.y, 0, 1);
    const cw = clamp(crop.w, 0, 1 - x);
    const ch = clamp(crop.h, 0, 1 - y);
    const px = Math.round(x * w);
    const py = Math.round(y * h);
    return { x: px, y: py, w: Math.max(1, Math.min(w - px, Math.round(cw * w))), h: Math.max(1, Math.min(h - py, Math.round(ch * h))) };
  }
  const ratio = crop.ratio > 0 && Number.isFinite(crop.ratio) ? crop.ratio : 1;
  const box = maxBox(w, h, ratio);
  const k = clamp(crop.k, 0.05, 1);
  const bw = Math.max(1, Math.round(box.w * k));
  const bh = Math.max(1, Math.round(box.h * k));
  const x = Math.round(clamp(crop.cx * w - bw / 2, 0, w - bw));
  const y = Math.round(clamp(crop.cy * h - bh / 2, 0, h - bh));
  return { x, y, w: Math.min(bw, w - x), h: Math.min(bh, h - y) };
}

export interface ResizePlan {
  /** Output canvas size. */
  cw: number;
  ch: number;
  /** Part of the (cropped) source to draw, relative to the crop. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Where it lands on the canvas. */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** true when the background shows around the image. */
  padded: boolean;
}

const MAX_SIDE = 16384;

/** Output size and draw rectangle for resizing a w × h image. */
export function resizePlan(w: number, h: number, resize: ResizeSpec, presets: SizePreset[] = SIZE_PRESETS): ResizePlan {
  const whole = (cw: number, ch: number): ResizePlan => {
    const W = Math.max(1, Math.min(MAX_SIDE, Math.round(cw)));
    const H = Math.max(1, Math.min(MAX_SIDE, Math.round(ch)));
    return { cw: W, ch: H, sx: 0, sy: 0, sw: w, sh: h, dx: 0, dy: 0, dw: W, dh: H, padded: false };
  };
  switch (resize.mode) {
    case "none":
      return whole(w, h);
    case "percent": {
      const p = clamp(resize.percent || 100, 1, 1000) / 100;
      return whole(w * p, h * p);
    }
    case "longest": {
      const long = Math.max(w, h);
      const s = resize.px > 0 ? Math.min(1, resize.px / long) : 1;
      return whole(w * s, h * s);
    }
    case "px": {
      const tw = resize.width && resize.width > 0 ? resize.width : null;
      const th = resize.height && resize.height > 0 ? resize.height : null;
      if (tw && th) return whole(tw, th);
      if (tw) return whole(tw, (h * tw) / w);
      if (th) return whole((w * th) / h, th);
      return whole(w, h);
    }
    case "preset": {
      const p = presets.find((x) => x.id === resize.id);
      if (!p) return whole(w, h);
      if (p.kind === "max") {
        const s = Math.min(1, p.width / w, p.height / h);
        return whole(w * s, h * s);
      }
      const tw = p.width;
      const th = p.height;
      if (resize.fit === "cover") {
        const box = maxBox(w, h, tw / th);
        const sw = Math.round(box.w);
        const sh = Math.round(box.h);
        return { cw: tw, ch: th, sx: Math.round((w - sw) / 2), sy: Math.round((h - sh) / 2), sw, sh, dx: 0, dy: 0, dw: tw, dh: th, padded: false };
      }
      const s = Math.min(tw / w, th / h);
      const dw = Math.round(w * s);
      const dh = Math.round(h * s);
      return { cw: tw, ch: th, sx: 0, sy: 0, sw: w, sh: h, dx: Math.round((tw - dw) / 2), dy: Math.round((th - dh) / 2), dw, dh, padded: dw < tw || dh < th };
    }
  }
}

/** Full pipeline size: rotate → crop → resize. */
export function outputSize(w: number, h: number, e: Pick<EditOptions, "rotate" | "crop" | "resize">) {
  const o = orientedSize(w, h, e.rotate);
  const c = cropPixels(o.w, o.h, e.crop);
  const r = resizePlan(c.w, c.h, e.resize);
  return { w: r.cw, h: r.ch };
}

/** Anchor point and text alignment for a watermark on a cw × ch canvas. */
export function watermarkAnchor(cw: number, ch: number, pos: Exclude<WatermarkPos, "tile">, margin: number) {
  const col = pos === "c" ? "c" : pos[1] === "l" ? "l" : pos[1] === "r" ? "r" : "c";
  const row = pos === "c" ? "m" : pos[0];
  const x = col === "l" ? margin : col === "r" ? cw - margin : cw / 2;
  const y = row === "t" ? margin : row === "b" ? ch - margin : ch / 2;
  return {
    x,
    y,
    align: (col === "l" ? "left" : col === "r" ? "right" : "center") as CanvasTextAlign,
    baseline: (row === "t" ? "top" : row === "b" ? "bottom" : "middle") as CanvasTextBaseline,
  };
}

/**
 * Output file name from a pattern. Tokens: {name} original name without extension, {n} position (1, 2…),
 * {nn}/{nnn} zero-padded, {w} {h} output size, {date} YYYY-MM-DD, {format} e.g. jpg. The extension is added for you.
 */
export function renameOutput(pattern: string, v: { name: string; n: number; w?: number; h?: number; ext: string; date?: Date }): string {
  const base = v.name.replace(/\.[^./\\]+$/, "") || "image";
  const d = v.date ?? new Date();
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const p = (pattern || "{name}").trim() || "{name}";
  let out = p.replace(/\{(name|nnn|nn|n|w|h|date|format)\}/gi, (_, t: string) => {
    switch (t.toLowerCase()) {
      case "name":
        return base;
      case "n":
        return String(v.n);
      case "nn":
        return String(v.n).padStart(2, "0");
      case "nnn":
        return String(v.n).padStart(3, "0");
      case "w":
        return v.w ? String(v.w) : "";
      case "h":
        return v.h ? String(v.h) : "";
      case "date":
        return date;
      default:
        return v.ext;
    }
  });
  // eslint-disable-next-line no-control-regex -- strip control chars from file names
  out = out.replace(/[\u0000-\u001f<>:"/\\|?*]+/g, "-").replace(/\s+/g, " ").replace(/^[.\s-]+|[.\s]+$/g, "");
  if (!out) out = base;
  return `${out.slice(0, 180)}.${v.ext}`;
}

export type PageSize = "a4" | "letter" | "fit";
/** PDF page sizes in points (1/72 inch). */
export const PAGE_SIZES: Record<Exclude<PageSize, "fit">, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792] };
export const mmToPt = (v: number) => (v / 25.4) * 72;

/**
 * Page size and image placement for one image on a PDF page. Fixed sizes turn landscape for landscape
 * images; the image is scaled to fit inside the margins (never cropped) and centred. "fit" makes the page
 * the image's size (at 72 dpi-equivalent scaling to `fitLong` points on the long side) plus margins.
 */
export function pdfPlacement(imgW: number, imgH: number, size: PageSize, marginPt: number, fitLong = 842) {
  const m = Math.max(0, marginPt);
  if (size === "fit") {
    const s = fitLong / Math.max(imgW, imgH);
    const w = imgW * s;
    const h = imgH * s;
    return { pageW: w + 2 * m, pageH: h + 2 * m, x: m, y: m, w, h };
  }
  let [pw, ph] = PAGE_SIZES[size];
  if (imgW > imgH) [pw, ph] = [ph, pw];
  const aw = Math.max(1, pw - 2 * m);
  const ah = Math.max(1, ph - 2 * m);
  const s = Math.min(aw / imgW, ah / imgH);
  const w = imgW * s;
  const h = imgH * s;
  return { pageW: pw, pageH: ph, x: (pw - w) / 2, y: (ph - h) / 2, w, h };
}
