import { z } from "zod";
import type { Board, Item } from "./model";

// ───────── Reminders on tasks and cards ─────────
/** One reminder as the person's devices get it. */
export interface Reminder {
  id: string;
  board: string;
  /** The board's name. */
  name: string;
  title: string;
  at: number;
}
const id = z.string().regex(/^[\w-]{1,64}$/);
const at = z.number().int().min(0).max(8.64e15);
export const boardReminders = z.object({
  board: id,
  name: z.string().transform((v) => v.slice(0, 120)),
  /** When the board was last edited, so an old copy on another device can't bring back old reminders. */
  u: at,
  items: z.array(z.object({ id, title: z.string().min(1).max(160), at })).max(200),
});
export type BoardReminders = z.infer<typeof boardReminders>;
export const remindersRequest = z.object({ boards: z.array(boardReminders).min(1).max(50) });

/** A missed reminder still shows when Snapdeft opens again within this time. */
export const LATE_MS = 12 * 3_600_000;
export const MAX_REMINDERS = 500;

const NAME: Record<Item["kind"], string> = { note: "Note", text: "Text", todo: "To-do list", image: "Photo", file: "File", link: "Link", table: "Table", group: "Section", folder: "Folder", shape: "Shape" };
export const cardTitle = (i: Item) => (i.text?.trim().split("\n")[0] || i.file?.name || NAME[i.kind]).slice(0, 160);

/** Every reminder on a board. Ticked tasks don't ring. */
export function remindersOf(b: Board): BoardReminders {
  const items = b.deletedAt
    ? []
    : b.items.flatMap((i) => [...(i.r ? [{ id: i.id, title: cardTitle(i), at: i.r }] : []), ...(i.checks ?? []).filter((c) => c.r && !c.d).map((c) => ({ id: c.id, title: (c.t.trim() || cardTitle(i)).slice(0, 160), at: c.r! }))]);
  return { board: b.id, name: b.name || "Board", u: Math.max(b.u, ...b.items.map((i) => i.u)), items: items.sort((x, y) => x.at - y.at).slice(0, 200) };
}

/** Joins what a device sends with what is kept for the person. Past reminders and empty boards drop out. */
export function mergeReminders(kept: BoardReminders[], sent: BoardReminders[], now: number): BoardReminders[] {
  const all = new Map(kept.map((b) => [b.board, b]));
  for (const b of sent) if ((all.get(b.board)?.u ?? 0) <= b.u) all.set(b.board, b);
  let left = MAX_REMINDERS;
  return [...all.values()]
    .map((b) => ({ ...b, items: b.items.filter((i) => i.at > now - LATE_MS) }))
    .filter((b) => b.items.length)
    .sort((a, b) => b.u - a.u)
    .map((b) => ({ ...b, items: b.items.slice(0, Math.max(0, (left -= b.items.length) + b.items.length)) }))
    .filter((b) => b.items.length);
}
export const listReminders = (kept: BoardReminders[], now: number): Reminder[] =>
  kept.flatMap((b) => b.items.filter((i) => i.at > now - LATE_MS).map((i) => ({ ...i, board: b.board, name: b.name }))).sort((a, b) => a.at - b.at);

/** Quick choices, in the person's own time. */
export function quickTimes(now: Date): { label: string; at: number }[] {
  const day = (add: number, h: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h).getTime();
  const monday = (8 - now.getDay()) % 7 || 7;
  return [
    { label: "In 1 hour", at: Math.ceil((now.getTime() + 3_600_000) / 60_000) * 60_000 },
    ...(now.getHours() < 17 ? [{ label: "This evening", at: day(0, 18) }] : []),
    { label: "Tomorrow morning", at: day(1, 9) },
    ...(monday > 1 ? [{ label: "Monday morning", at: day(monday, 9) }] : []),
  ];
}
