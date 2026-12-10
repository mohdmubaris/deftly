/** Pure batch-queue logic for the background remover (unit tested). */

export const MAX_BATCH = 30;

export type QueueStatus = "idle" | "queued" | "working" | "done" | "error";
export type PlanId = "free" | "plus" | "pro";

export interface QueueEntry {
  id: string;
  status: QueueStatus;
}

/** First queued entry, in the order they were added. */
export const nextQueued = <T extends QueueEntry>(items: readonly T[]): T | null => items.find((i) => i.status === "queued") ?? null;

export interface QueueProgress {
  total: number;
  finished: number;
  done: number;
  failed: number;
  waiting: number;
  /** 0..1, counting the item being worked on as half done. */
  fraction: number;
}

export function queueProgress(items: readonly QueueEntry[]): QueueProgress {
  let done = 0;
  let failed = 0;
  let working = 0;
  let waiting = 0;
  for (const i of items) {
    if (i.status === "done") done++;
    else if (i.status === "error") failed++;
    else if (i.status === "working") working++;
    else waiting++;
  }
  const total = items.length;
  const finished = done + failed;
  return { total, finished, done, failed, waiting, fraction: total ? Math.min(1, (finished + working * 0.5) / total) : 0 };
}

/** How many of the incoming files fit in the batch. */
export function admit(current: number, incoming: number, max = MAX_BATCH): { accepted: number; rejected: number } {
  const room = Math.max(0, max - current);
  const accepted = Math.min(room, Math.max(0, incoming));
  return { accepted, rejected: Math.max(0, incoming - accepted) };
}

/** Marks every idle (or failed, when `retryFailed`) entry as queued. */
export function enqueueAll<T extends QueueEntry>(items: readonly T[], retryFailed = false): T[] {
  return items.map((i) => (i.status === "idle" || (retryFailed && i.status === "error") ? { ...i, status: "queued" as const } : i));
}

/** AI credits a run costs: 1 per photo, +1 per photo for AI shadows / relighting. */
export const aiCredits = (photos: number, extras: boolean) => Math.max(0, photos) * (extras ? 2 : 1);

/** AI removal needs Plus; running it on several photos at once needs Pro. */
export function aiAccess(plan: PlanId | null, photos: number): { allowed: boolean; need: PlanId | null } {
  if (!plan || plan === "free") return { allowed: false, need: "plus" };
  if (photos > 1 && plan !== "pro") return { allowed: false, need: "pro" };
  return { allowed: true, need: null };
}
