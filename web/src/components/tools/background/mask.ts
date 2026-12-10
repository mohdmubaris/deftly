/**
 * Pure mask maths for the on-device background remover (no DOM — unit tested in node).
 * All masks are single-channel, row-major, values 0..1 unless noted.
 */

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Pascal VOC (DeepLab v3) labels that should be treated as background, not the subject. */
const BACKGROUND_LABELS = /^(background|__background__|diningtable|dining table)$/i;

/**
 * Indices of the classes to drop. DeepLab v3 ships the VOC label map (background = 0,
 * diningtable = 11); a table under a product is almost never what people want to keep.
 */
export function excludedClassIndices(labels: readonly string[], maskCount: number): number[] {
  const fromLabels = labels.map((l, i) => (BACKGROUND_LABELS.test(l.trim()) ? i : -1)).filter((i) => i >= 0 && i < maskCount);
  if (fromLabels.length) return fromLabels;
  return maskCount >= 21 ? [0, 11] : [0];
}

/** Foreground confidence = 1 − (sum of the excluded class confidences), clamped to 0..1. */
export function foregroundFromExcluded(excluded: readonly ArrayLike<number>[], length: number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    let bg = 0;
    for (const m of excluded) bg += m[i] ?? 0;
    const v = 1 - bg;
    out[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return out;
}

/** Share of pixels at or above the threshold (0..1). */
export function coverage(mask: ArrayLike<number>, threshold = 0.5): number {
  if (!mask.length) return 0;
  let n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] >= threshold) n++;
  return n / mask.length;
}

/** Mean value in a small window around a normalised point. */
export function meanAround(mask: ArrayLike<number>, w: number, h: number, nx: number, ny: number, radius = 2): number {
  const cx = Math.min(w - 1, Math.max(0, Math.round(nx * (w - 1))));
  const cy = Math.min(h - 1, Math.max(0, Math.round(ny * (h - 1))));
  let sum = 0;
  let n = 0;
  for (let y = Math.max(0, cy - radius); y <= Math.min(h - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(w - 1, cx + radius); x++) {
      sum += mask[y * w + x];
      n++;
    }
  }
  return n ? sum / n : 0;
}

/**
 * The tapped / centre point is, by definition, on the subject. If the model's mask says it
 * isn't (some exports flip foreground/background), invert it.
 */
export function orientToPoint(mask: Float32Array, w: number, h: number, nx: number, ny: number): Float32Array {
  if (meanAround(mask, w, h, nx, ny) >= 0.5) return mask;
  const out = new Float32Array(mask.length);
  for (let i = 0; i < mask.length; i++) out[i] = 1 - mask[i];
  return out;
}

/** Hermite smoothstep: sharpens a soft confidence map while keeping a smooth edge ramp. */
export function smoothstepMask(mask: ArrayLike<number>, lo = 0.3, hi = 0.7): Float32Array {
  const out = new Float32Array(mask.length);
  const span = hi - lo || 1e-6;
  for (let i = 0; i < mask.length; i++) {
    const t = Math.min(1, Math.max(0, (mask[i] - lo) / span));
    out[i] = t * t * (3 - 2 * t);
  }
  return out;
}

/** Separable box blur with edge clamping — feathers the cut-out edge. */
export function boxBlur(mask: ArrayLike<number>, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(0, Math.floor(radius));
  const src = Float32Array.from(mask as ArrayLike<number>);
  if (r === 0 || w === 0 || h === 0) return src;
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const size = 2 * r + 1;
  const clamp = (v: number, max: number) => (v < 0 ? 0 : v > max ? max : v);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[row + clamp(k, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / size;
      acc += src[row + clamp(x + r + 1, w - 1)] - src[row + clamp(x - r, w - 1)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += tmp[clamp(k, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / size;
      acc += tmp[clamp(y + r + 1, h - 1) * w + x] - tmp[clamp(y - r, h - 1) * w + x];
    }
  }
  return out;
}

/** Feather radius in mask pixels: ~0.3% of the long edge, at least 1 px. */
export const featherRadius = (w: number, h: number) => Math.max(1, Math.round(Math.max(w, h) / 320));

/** Confidence → final alpha: sharpen, then feather. */
export function refineAlpha(mask: ArrayLike<number>, w: number, h: number): Float32Array {
  return boxBlur(smoothstepMask(mask, 0.3, 0.7), w, h, featherRadius(w, h));
}

/** RGBA bytes (black, alpha = mask) ready for `new ImageData(...)`. */
export function alphaToRgba(alpha: ArrayLike<number>): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(alpha.length * 4);
  for (let i = 0; i < alpha.length; i++) out[i * 4 + 3] = Math.round(alpha[i] * 255);
  return out;
}

/**
 * Tight bounding box of the pixels whose value exceeds `threshold`.
 * Works on single-channel masks (stride 1) or RGBA bytes (stride 4, offset 3).
 */
export function boundsOf(values: ArrayLike<number>, w: number, h: number, threshold: number, stride = 1, offset = 0): Bounds | null {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (values[(y * w + x) * stride + offset] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/** Scales bounds measured on a small mask back to full-size coordinates. */
export function scaleBounds(b: Bounds, sx: number, sy: number): Bounds {
  return { x: b.x * sx, y: b.y * sy, w: b.w * sx, h: b.h * sy };
}
