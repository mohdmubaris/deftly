/**
 * Pure matte maths for the on-device remover (no DOM — unit tested in node, also used in the worker).
 * Alphas are single-channel Float32 0..1, row-major. RGBA is 8-bit, 4 bytes per pixel.
 */
import { boxBlur, smoothstepMask } from "./mask";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** User edge controls. Units are "pixels on a 1000 px photo" so they feel the same at any size. */
export interface EdgeSettings {
  /** Soften the edge, 0..20. */
  feather: number;
  /** Grow (+) or shrink (−) the cut-out, −20..20. */
  shift: number;
  /** Round off jagged edges, 0..20. */
  smooth: number;
}

export const DEFAULT_EDGES: EdgeSettings = { feather: 0, shift: 0, smooth: 0 };

/** Converts a "per 1000 px" control value into pixels for a matte of this size. */
export const edgePx = (value: number, w: number, h: number) => (value * Math.max(w, h)) / 1000;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Rec. 601 luma of RGBA bytes, 0..1. */
export function lumaOf(rgba: ArrayLike<number>, n: number): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = (0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]) / 255;
  return out;
}

/** Bilinear resize of a single-channel map (pixel centres aligned). */
export function resizeBilinear(src: ArrayLike<number>, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh);
  if (sw === dw && sh === dh) {
    for (let i = 0; i < out.length; i++) out[i] = src[i];
    return out;
  }
  const sx = sw / dw;
  const sy = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const tx = fx - x0;
      const a = src[y0 * sw + x0] + (src[y0 * sw + x1] - src[y0 * sw + x0]) * tx;
      const b = src[y1 * sw + x0] + (src[y1 * sw + x1] - src[y1 * sw + x0]) * tx;
      out[y * dw + x] = a + (b - a) * ty;
    }
  }
  return out;
}

/**
 * Guided filter (He et al.) with a grey guide: transfers the photo's real edges (hair, fur, fuzzy
 * outlines) onto an upscaled, blurry model mask. `r` is the window radius, `eps` the edge threshold.
 */
export function guidedFilter(guide: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h;
  const ip = new Float32Array(n);
  const ii = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    ip[i] = guide[i] * p[i];
    ii[i] = guide[i] * guide[i];
  }
  const meanI = boxBlur(guide, w, h, r);
  const meanP = boxBlur(p, w, h, r);
  const corrIp = boxBlur(ip, w, h, r);
  const corrI = boxBlur(ii, w, h, r);
  const a = ip; // reuse buffers
  const b = ii;
  for (let i = 0; i < n; i++) {
    const varI = corrI[i] - meanI[i] * meanI[i];
    const cov = corrIp[i] - meanI[i] * meanP[i];
    a[i] = cov / (varI + eps);
    b[i] = meanP[i] - a[i] * meanI[i];
  }
  const meanA = boxBlur(a, w, h, r);
  const meanB = boxBlur(b, w, h, r);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = clamp01(meanA[i] * guide[i] + meanB[i]);
  return out;
}

/**
 * Model mask (any resolution) → refined matte at the photo's matte resolution.
 * Confident areas stay solid; the uncertain band around the edge follows the photo (matting-style).
 */
export function refineMatte(mask: Float32Array, mw: number, mh: number, rgba: ArrayLike<number>, w: number, h: number, opts: { radius?: number; eps?: number } = {}): Float32Array {
  const up = resizeBilinear(mask, mw, mh, w, h);
  const guide = lumaOf(rgba, w * h);
  const r = Math.max(2, Math.round(opts.radius ?? Math.max(w, h) / 160));
  const filtered = guidedFilter(guide, up, w, h, r, opts.eps ?? 1e-3);
  // Blend: keep the model where it is sure, use the guided result in the transition band.
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    const m = up[i];
    const certainty = Math.abs(m - 0.5) * 2; // 0 at the edge, 1 when sure
    const k = certainty > 0.96 ? 1 : certainty * certainty;
    out[i] = clamp01(m * k + filtered[i] * (1 - k));
  }
  return out;
}

/** Grow (px > 0) or shrink (px < 0) the matte with a soft ramp. */
export function growShrink(alpha: Float32Array, w: number, h: number, px: number): Float32Array {
  const r = Math.round(Math.abs(px));
  if (r < 1) return alpha;
  const b = boxBlur(alpha, w, h, r);
  const out = new Float32Array(alpha.length);
  if (px > 0) for (let i = 0; i < out.length; i++) out[i] = Math.max(alpha[i], clamp01(b[i] * 2));
  else for (let i = 0; i < out.length; i++) out[i] = Math.min(alpha[i], clamp01(b[i] * 2 - 1));
  return out;
}

/** Rounds off jaggies: blur, then re-sharpen around 0.5. */
export function smoothMatte(alpha: Float32Array, w: number, h: number, px: number): Float32Array {
  const r = Math.round(px);
  if (r < 1) return alpha;
  return smoothstepMask(boxBlur(alpha, w, h, r), 0.3, 0.7);
}

/** Soft edge: two box blurs ≈ a Gaussian. */
export function featherMatte(alpha: Float32Array, w: number, h: number, px: number): Float32Array {
  const r = Math.round(px / 2);
  if (px < 0.5) return alpha;
  if (r < 1) return boxBlur(alpha, w, h, 1);
  return boxBlur(boxBlur(alpha, w, h, r), w, h, r);
}

/** Applies the user's edge settings in a fixed order: shift → smooth → feather. */
export function adjustMatte(alpha: Float32Array, w: number, h: number, s: EdgeSettings): Float32Array {
  let a = alpha;
  if (s.shift) a = growShrink(a, w, h, edgePx(s.shift, w, h));
  if (s.smooth) a = smoothMatte(a, w, h, edgePx(s.smooth, w, h));
  if (s.feather) a = featherMatte(a, w, h, edgePx(s.feather, w, h));
  return a;
}

// ───────────── manual refine brush ─────────────

/** Edit layer value → strength −1 (erased) … +1 (restored). Stored as Int8 (−127..127). */
export const EDIT_SCALE = 127;

export function applyEditValue(a: number, e: number): number {
  if (e === 0) return a;
  const s = e / EDIT_SCALE;
  return s > 0 ? a + (1 - a) * s : a * (1 + s);
}

/** Final alpha = adjusted matte with the brush layer on top. */
export function applyEdits(alpha: Float32Array, edit: Int8Array | null): Float32Array {
  if (!edit) return alpha;
  const out = new Float32Array(alpha.length);
  for (let i = 0; i < out.length; i++) out[i] = applyEditValue(alpha[i], edit[i]);
  return out;
}

/** Brush falloff: 1 inside the hard core, smooth ramp to 0 at the rim. */
export function brushFalloff(dist: number, radius: number, hardness: number): number {
  if (radius <= 0 || dist >= radius) return 0;
  const t = dist / radius;
  const h = Math.min(0.99, Math.max(0, hardness));
  if (t <= h) return 1;
  const u = 1 - (t - h) / (1 - h);
  return u * u * (3 - 2 * u);
}

/**
 * Paints one round dab into the edit layer. Returns the touched rectangle (or null).
 * Later dabs win over earlier ones: e ← e·(1−s) ± s.
 */
export function paintDab(edit: Int8Array, w: number, h: number, cx: number, cy: number, radius: number, hardness: number, mode: "erase" | "restore", opacity = 1): Rect | null {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(w - 1, Math.ceil(cx + radius));
  const y1 = Math.min(h - 1, Math.ceil(cy + radius));
  if (x1 < x0 || y1 < y0) return null;
  const target = mode === "erase" ? -EDIT_SCALE : EDIT_SCALE;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const s = brushFalloff(Math.hypot(x + 0.5 - cx, y + 0.5 - cy), radius, hardness) * opacity;
      if (s <= 0) continue;
      const i = y * w + x;
      edit[i] = Math.round(edit[i] * (1 - s) + target * s);
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Dabs along a segment so fast strokes have no gaps. */
export function paintLine(edit: Int8Array, w: number, h: number, ax: number, ay: number, bx: number, by: number, radius: number, hardness: number, mode: "erase" | "restore"): Rect | null {
  const step = Math.max(1, radius / 4);
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
  let box: Rect | null = null;
  for (let k = 1; k <= steps; k++) {
    const t = k / steps;
    // Dabs overlap, so each is lighter to keep the stroke even.
    const r = paintDab(edit, w, h, ax + (bx - ax) * t, ay + (by - ay) * t, radius, hardness, mode, 0.6);
    box = unionRect(box, r);
  }
  return box;
}

export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** Undo/redo for the edit layer (snapshots taken before each stroke). */
export class EditHistory {
  private undoStack: Int8Array[] = [];
  private redoStack: Int8Array[] = [];
  constructor(private limit = 20) {}
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
  /** Call before changing `current`. */
  push(current: Int8Array) {
    this.undoStack.push(current.slice());
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }
  undo(current: Int8Array): Int8Array | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(current.slice());
    return prev;
  }
  redo(current: Int8Array): Int8Array | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(current.slice());
    return next;
  }
}

// ───────────── colour decontamination (Blur-Fusion, Germer et al. 2021) ─────────────

export interface FBEstimate {
  /** Smoothed foreground / background colours, 3 floats (0..255) per pixel. */
  F: Float32Array;
  B: Float32Array;
  w: number;
  h: number;
}

/** F̂ = blur(I·α)/blur(α), B̂ = blur(I·(1−α))/blur(1−α), per channel. */
export function estimateFB(rgba: ArrayLike<number>, alpha: Float32Array, w: number, h: number, r: number): FBEstimate {
  const n = w * h;
  const inv = new Float32Array(n);
  for (let i = 0; i < n; i++) inv[i] = 1 - alpha[i];
  const ba = boxBlur(alpha, w, h, r);
  const bi = boxBlur(inv, w, h, r);
  const F = new Float32Array(n * 3);
  const B = new Float32Array(n * 3);
  const chan = new Float32Array(n);
  const chanB = new Float32Array(n);
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < n; i++) {
      const v = rgba[i * 4 + c];
      chan[i] = v * alpha[i];
      chanB[i] = v * inv[i];
    }
    const fa = boxBlur(chan, w, h, r);
    const fb = boxBlur(chanB, w, h, r);
    for (let i = 0; i < n; i++) {
      const v = rgba[i * 4 + c];
      F[i * 3 + c] = ba[i] > 1e-4 ? fa[i] / ba[i] : v;
      B[i * 3 + c] = bi[i] > 1e-4 ? fb[i] / bi[i] : v;
    }
  }
  return { F, B, w, h };
}

/** Bilinear sample of a 3-channel estimate at a (possibly different) resolution. */
function sample3(est: Float32Array, ew: number, eh: number, fx: number, fy: number, c: number): number {
  const x = Math.min(ew - 1, Math.max(0, fx));
  const y = Math.min(eh - 1, Math.max(0, fy));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(ew - 1, x0 + 1);
  const y1 = Math.min(eh - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const a = est[(y0 * ew + x0) * 3 + c] + (est[(y0 * ew + x1) * 3 + c] - est[(y0 * ew + x0) * 3 + c]) * tx;
  const b = est[(y1 * ew + x0) * 3 + c] + (est[(y1 * ew + x1) * 3 + c] - est[(y1 * ew + x0) * 3 + c]) * tx;
  return a + (b - a) * ty;
}

/**
 * Builds the cut-out RGBA: colours in the soft edge band are replaced by the estimated foreground
 * colour F = F̂ + α(I − αF̂ − (1−α)B̂), which removes the old background's colour spill.
 */
export function composeCutout(rgba: ArrayLike<number>, alpha: Float32Array, w: number, h: number, est: FBEstimate | null): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4);
  const sx = est ? est.w / w : 1;
  const sy = est ? est.h / h : 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const j = i * 4;
      const a = alpha[i];
      out[j + 3] = Math.round(a * 255);
      if (!est || a >= 0.996 || a <= 0.004) {
        out[j] = rgba[j];
        out[j + 1] = rgba[j + 1];
        out[j + 2] = rgba[j + 2];
        continue;
      }
      const fx = (x + 0.5) * sx - 0.5;
      const fy = (y + 0.5) * sy - 0.5;
      for (let c = 0; c < 3; c++) {
        const f = sample3(est.F, est.w, est.h, fx, fy, c);
        const b = sample3(est.B, est.w, est.h, fx, fy, c);
        out[j + c] = f + a * (rgba[j + c] - a * f - (1 - a) * b);
      }
    }
  }
  return out;
}

/** Blur radius for the colour estimate: ~1% of the long edge. */
export const decontaminationRadius = (w: number, h: number) => Math.max(2, Math.round(Math.max(w, h) / 100));
