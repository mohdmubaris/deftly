/** Small batch helpers shared by the converter and compressor (pure, unit-tested). */

/** Most files one batch accepts. */
export const MAX_BATCH = 30;

/** How many files to process at once: from the CPU count, between 1 and 3 (keeps memory and the UI calm). */
export function poolSize(hardwareConcurrency?: number | null): number {
  const hc = hardwareConcurrency && Number.isFinite(hardwareConcurrency) ? Math.floor(hardwareConcurrency) : 2;
  return Math.max(1, Math.min(3, hc - 1));
}

/** Splits incoming files into what still fits in the batch and how many were turned away. */
export function takeUpTo<T>(currentCount: number, incoming: T[], max = MAX_BATCH): { accepted: T[]; rejected: number } {
  const room = Math.max(0, max - currentCount);
  return { accepted: incoming.slice(0, room), rejected: Math.max(0, incoming.length - room) };
}

/**
 * Runs `worker` over `items` with at most `limit` in flight. Resolves when every started job settles.
 * Errors thrown by a worker are passed to `onError` (the pool keeps going). Stops starting new jobs once `signal` aborts.
 */
export async function runPool<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>,
  opts: { signal?: AbortSignal; onError?: (e: unknown, item: T, index: number) => void } = {},
): Promise<void> {
  let next = 0;
  const size = Math.max(1, Math.min(limit, items.length));
  const lane = async () => {
    while (next < items.length) {
      if (opts.signal?.aborted) return;
      const i = next++;
      try {
        await worker(items[i], i);
      } catch (e) {
        opts.onError?.(e, items[i], i);
      }
    }
  };
  await Promise.all(Array.from({ length: size }, lane));
}
