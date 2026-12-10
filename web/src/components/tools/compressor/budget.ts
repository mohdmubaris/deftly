/** Size-budget search shared by image and PDF compression (pure; the encoder is injected). */

export interface BudgetOptions {
  /** Lowest JPEG/WebP quality we are willing to use (0..1). */
  minQ?: number;
  /** Highest quality worth trying (0..1). */
  maxQ?: number;
  /** Binary-search iterations per scale. */
  steps?: number;
  /** Downscale factors tried in order when even minQ doesn't fit. */
  scales?: number[];
  signal?: AbortSignal;
}

export interface BudgetResult<T> {
  result: T;
  quality: number;
  scale: number;
  /** false when nothing fit — `result` is then the smallest attempt. */
  fits: boolean;
  attempts: number;
}

export const DEFAULT_SCALES = [1, 0.8, 0.64, 0.5, 0.4, 0.32];

const abortError = () => new DOMException("Cancelled", "AbortError");

/**
 * Finds the highest quality (at the largest scale) whose encoded size fits `budget` bytes.
 * Tries max quality first, then binary-searches; drops resolution only when the lowest quality is too big.
 */
export async function fitToBudget<T extends { size: number }>(
  encode: (quality: number, scale: number) => Promise<T>,
  budget: number,
  opts: BudgetOptions = {},
): Promise<BudgetResult<T>> {
  const minQ = opts.minQ ?? 0.35;
  const maxQ = Math.max(minQ, opts.maxQ ?? 0.92);
  const steps = opts.steps ?? 6;
  const scales = opts.scales?.length ? opts.scales : DEFAULT_SCALES;
  let attempts = 0;
  let smallest: BudgetResult<T> | null = null;
  const run = async (q: number, s: number) => {
    if (opts.signal?.aborted) throw abortError();
    attempts++;
    const r = await encode(q, s);
    if (!smallest || r.size < smallest.result.size) smallest = { result: r, quality: q, scale: s, fits: false, attempts };
    return r;
  };

  for (const scale of scales) {
    const top = await run(maxQ, scale);
    if (top.size <= budget) return { result: top, quality: maxQ, scale, fits: true, attempts };
    const bottom = await run(minQ, scale);
    if (bottom.size > budget) continue;
    let lo = minQ;
    let hi = maxQ;
    let best: T = bottom;
    for (let i = 0; i < steps && hi - lo > 0.015; i++) {
      const mid = (lo + hi) / 2;
      const r = await run(mid, scale);
      if (r.size <= budget) {
        lo = mid;
        best = r;
      } else hi = mid;
    }
    return { result: best, quality: lo, scale, fits: true, attempts };
  }
  const s = smallest as BudgetResult<T> | null;
  if (!s) throw new Error("Nothing to compress.");
  return { ...s, attempts };
}

/** Scales (w, h) down so the long edge is at most maxEdge. Never upscales. */
export function scaleToMaxEdge(w: number, h: number, maxEdge?: number | null): { w: number; h: number; scale: number } {
  if (!maxEdge || Math.max(w, h) <= maxEdge) return { w, h, scale: 1 };
  const scale = maxEdge / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scale };
}
