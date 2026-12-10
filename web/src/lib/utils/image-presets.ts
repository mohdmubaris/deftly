export interface ImagePreset {
  id: string;
  label: string;
  width?: number;
  height?: number;
  fit: "cover" | "contain" | "none";
}

/** 35 × 45 mm at 300 dpi → 413 × 531 px. */
export const mmToPx = (mm: number, dpi = 300) => Math.round((mm / 25.4) * dpi);

export const IMAGE_PRESETS: ImagePreset[] = [
  { id: "original", label: "Original size", fit: "none" },
  { id: "ig-post", label: "Instagram post · 1080×1080", width: 1080, height: 1080, fit: "cover" },
  { id: "ig-portrait", label: "Instagram portrait · 1080×1350", width: 1080, height: 1350, fit: "cover" },
  { id: "story", label: "Story / Reel · 1080×1920", width: 1080, height: 1920, fit: "cover" },
  { id: "wa-dp", label: "WhatsApp profile · 640×640", width: 640, height: 640, fit: "cover" },
  { id: "passport", label: "Passport photo · 35×45 mm", width: mmToPx(35), height: mmToPx(45), fit: "cover" },
  { id: "hd", label: "Max 1920 px (smaller file)", width: 1920, height: 1920, fit: "contain" },
];

export interface Rect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
}

/** Computes the source crop and destination size for a resize. */
export function computeResize(srcW: number, srcH: number, preset: Pick<ImagePreset, "width" | "height" | "fit">): Rect {
  const full = { sx: 0, sy: 0, sw: srcW, sh: srcH };
  if (preset.fit === "none" || !preset.width || !preset.height) return { ...full, dw: srcW, dh: srcH };
  const tw = preset.width;
  const th = preset.height;
  if (preset.fit === "contain") {
    const scale = Math.min(1, tw / srcW, th / srcH);
    return { ...full, dw: Math.round(srcW * scale), dh: Math.round(srcH * scale) };
  }
  // cover: crop the centre to the target aspect ratio.
  const targetRatio = tw / th;
  const srcRatio = srcW / srcH;
  if (srcRatio > targetRatio) {
    const sw = Math.round(srcH * targetRatio);
    return { sx: Math.round((srcW - sw) / 2), sy: 0, sw, sh: srcH, dw: tw, dh: th };
  }
  const sh = Math.round(srcW / targetRatio);
  return { sx: 0, sy: Math.round((srcH - sh) / 2), sw: srcW, sh, dw: tw, dh: th };
}
