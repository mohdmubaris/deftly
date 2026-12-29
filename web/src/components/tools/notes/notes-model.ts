/**
 * Notes & To-do — data model and pure logic (no DOM, no IndexedDB). Unit tested in node.
 * Everything here lives on the person's device only; backups are plain JSON files they keep.
 */
import { z } from "zod";

export const NOTE_COLORS = ["plain", "butter", "mint", "sky", "lavender", "peach", "rose", "pistachio"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

/**
 * Muted note colours: a light tint of a hue over the card surface, so they work in light and dark
 * themes without depending on any palette token.
 */
const tint = (hue: number) => `color-mix(in oklab, var(--surface) 86%, oklch(0.72 0.09 ${hue}))`;
export const NOTE_COLOR_VAR: Record<NoteColor, string> = {
  plain: "var(--surface)",
  butter: tint(90),
  mint: tint(160),
  sky: tint(235),
  lavender: tint(295),
  peach: tint(55),
  rose: tint(10),
  pistachio: tint(125),
};

export const PRIORITIES = ["none", "low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };

export const TRASH_DAYS = 30;
const DAY_MS = 86_400_000;

// ───────────── Schemas (also used to validate imported backups) ─────────────

const id = z.string().min(1).max(80);
const ts = z.number().int().nonnegative();
const isoOrNull = z
  .string()
  .max(40)
  .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date")
  .nullable();

export const checkItemSchema = z.object({ id, text: z.string().max(500), done: z.boolean() });
export type CheckItem = z.infer<typeof checkItemSchema>;

export const noteSchema = z.object({
  id,
  title: z.string().max(300),
  body: z.string().max(50_000),
  color: z.enum(NOTE_COLORS),
  pinned: z.boolean(),
  tags: z.array(z.string().min(1).max(40)).max(20),
  checklist: z.array(checkItemSchema).max(200),
  state: z.enum(["active", "archived", "trashed"]),
  trashedAt: ts.nullable(),
  createdAt: ts,
  updatedAt: ts,
});
export type Note = z.infer<typeof noteSchema>;

export const subtaskSchema = z.object({ id, title: z.string().max(300), done: z.boolean() });
export type Subtask = z.infer<typeof subtaskSchema>;

export const todoSchema = z.object({
  id,
  listId: id,
  title: z.string().min(1).max(300),
  notes: z.string().max(5_000),
  /** ISO date-time (with offset) or null. When `allDay`, only the local date part matters. */
  due: isoOrNull,
  allDay: z.boolean(),
  priority: z.enum(PRIORITIES),
  done: z.boolean(),
  doneAt: ts.nullable(),
  subtasks: z.array(subtaskSchema).max(50),
  /** ISO date-time for this to-do's reminder, or null. */
  remindAt: isoOrNull,
  /** When the reminder was shown (so it isn't shown twice). */
  remindedAt: ts.nullable(),
  order: z.number(),
  createdAt: ts,
  updatedAt: ts,
});
export type Todo = z.infer<typeof todoSchema>;

export const todoListSchema = z.object({
  id,
  name: z.string().min(1).max(60),
  emoji: z.string().max(8),
  order: z.number(),
  createdAt: ts,
  updatedAt: ts,
});
export type TodoList = z.infer<typeof todoListSchema>;

export const TONE_IDS = ["chime", "marimba", "bell", "bubble", "harp", "sunrise", "digital", "softpulse"] as const;
export type ToneId = (typeof TONE_IDS)[number];

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const notesSettingsSchema = z.object({
  daily: z.object({ enabled: z.boolean(), time: hhmm, days: z.array(z.number().int().min(0).max(6)).max(7) }),
  tone: z.enum(TONE_IDS),
  volume: z.number().min(0).max(1),
  vibrate: z.boolean(),
  /** Show system notifications (needs browser permission). */
  notify: z.boolean(),
});
export type NotesSettings = z.infer<typeof notesSettingsSchema>;

export const DEFAULT_NOTES_SETTINGS: NotesSettings = {
  daily: { enabled: false, time: "08:00", days: [1, 2, 3, 4, 5] },
  tone: "chime",
  volume: 0.7,
  vibrate: true,
  notify: false,
};

export const DEFAULT_LIST_ID = "inbox";
export const defaultList = (now: number): TodoList => ({ id: DEFAULT_LIST_ID, name: "My to-dos", emoji: "", order: 0, createdAt: now, updatedAt: now });

// ───────────── Factories ─────────────

export function makeNote(id: string, now: number, init: Partial<Note> = {}): Note {
  return { id, title: "", body: "", color: "butter", pinned: false, tags: [], checklist: [], state: "active", trashedAt: null, createdAt: now, updatedAt: now, ...init };
}

export function makeTodo(id: string, now: number, init: Partial<Todo> & { title: string }): Todo {
  return {
    id,
    listId: DEFAULT_LIST_ID,
    notes: "",
    due: null,
    allDay: false,
    priority: "none",
    done: false,
    doneAt: null,
    subtasks: [],
    remindAt: null,
    remindedAt: null,
    order: now,
    createdAt: now,
    updatedAt: now,
    ...init,
  };
}

/** Lower-cased, de-duplicated, trimmed tags from "#work, home" style input. */
export function parseTags(input: string): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[,\s]+/)) {
    const t = raw.replace(/^#+/, "").trim().toLowerCase().slice(0, 40);
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 20);
}

/** "First line\nrest" → title + body (a single line becomes the body). */
export function splitQuickNote(text: string): { title: string; body: string } {
  const t = text.trim();
  const nl = t.indexOf("\n");
  if (nl === -1) return { title: "", body: t };
  return { title: t.slice(0, nl).trim().slice(0, 300), body: t.slice(nl + 1).trim() };
}

/**
 * Free (no AI) "transcript → checklist": one item per line, bullet, ";" or sentence, with filler like
 * "I need to" / "remember to" removed. Used when someone doesn't want to spend AI credits.
 */
export function splitIntoTasks(text: string, max = 25): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const pieces = text
    .replace(/\r\n?/g, "\n")
    .split(/\n|;|(?<=[.!?])\s+|\s+(?:and then|then|also|after that)\s+/i);
  for (const raw of pieces) {
    let t = raw
      .replace(/^\s*(?:[-*•]|\d{1,3}[.)])\s*(?:\[[ xX]\]\s*)?/, "")
      .replace(/^(?:and|so|ok(?:ay)?|um+|uh+)[,\s]+/i, "")
      .replace(/^(?:i\s+(?:need|have|want|should|must)\s+to|i've\s+got\s+to|i\s+gotta|remember\s+to|don't\s+forget\s+to|remind\s+me\s+to|need\s+to|have\s+to)\s+/i, "")
      .replace(/[\s.,!?;:]+$/, "")
      .trim();
    if (t.length < 2) continue;
    t = (t[0].toUpperCase() + t.slice(1)).slice(0, 300);
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

// ───────────── Notes: search, sorting, trash ─────────────

export function filterNotes(notes: Note[], opts: { state: Note["state"]; query?: string; tag?: string | null }): Note[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  return notes
    .filter((n) => n.state === opts.state)
    .filter((n) => !opts.tag || n.tags.includes(opts.tag))
    .filter((n) => !q || `${n.title}\n${n.body}\n${n.tags.join(" ")}\n${n.checklist.map((c) => c.text).join("\n")}`.toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

export const allTags = (notes: Note[]) => [...new Set(notes.filter((n) => n.state !== "trashed").flatMap((n) => n.tags))].sort();

/** Notes in the trash for more than 30 days. */
export const expiredTrash = (notes: Note[], now: number) => notes.filter((n) => n.state === "trashed" && n.trashedAt !== null && now - n.trashedAt >= TRASH_DAYS * DAY_MS);

export const daysLeftInTrash = (n: Note, now: number) => (n.trashedAt === null ? TRASH_DAYS : Math.max(0, Math.ceil((n.trashedAt + TRASH_DAYS * DAY_MS - now) / DAY_MS)));

// ───────────── To-dos: views ─────────────

export type TodoView = "today" | "upcoming" | "all" | "done";

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, -1);

/** The moment a to-do is due. All-day to-dos count as due at the end of their local day. */
export function dueTime(t: Pick<Todo, "due" | "allDay">): number | null {
  if (!t.due) return null;
  const d = new Date(t.due);
  if (Number.isNaN(d.getTime())) return null;
  return t.allDay ? endOfDay(d).getTime() : d.getTime();
}

export const isOverdue = (t: Todo, now: Date) => !t.done && (dueTime(t) ?? Infinity) < (t.allDay ? startOfDay(now).getTime() : now.getTime());

const byOrder = (a: Todo, b: Todo) => a.order - b.order || a.createdAt - b.createdAt;
const byDue = (a: Todo, b: Todo) => (dueTime(a) ?? Infinity) - (dueTime(b) ?? Infinity) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || byOrder(a, b);

/**
 * Today = open to-dos due today or earlier (overdue included). Upcoming = open, due after today.
 * All = every open to-do in manual order. Done = completed, newest first.
 */
export function todoView(todos: Todo[], view: TodoView, now: Date, listId?: string | null): Todo[] {
  const scoped = listId ? todos.filter((t) => t.listId === listId) : todos;
  const eod = endOfDay(now).getTime();
  switch (view) {
    case "today":
      return scoped.filter((t) => !t.done && (dueTime(t) ?? Infinity) <= eod).sort(byDue);
    case "upcoming":
      return scoped.filter((t) => !t.done && (dueTime(t) ?? -Infinity) > eod).sort(byDue);
    case "all":
      return scoped.filter((t) => !t.done).sort(byOrder);
    case "done":
      return scoped.filter((t) => t.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  }
}

/** Today's progress, for the summary card and the "all done" celebration. */
export function todayStats(todos: Todo[], now: Date) {
  const sod = startOfDay(now).getTime();
  const eod = endOfDay(now).getTime();
  const open = todoView(todos, "today", now);
  const doneToday = todos.filter((t) => t.done && (t.doneAt ?? 0) >= sod && (dueTime(t) ?? Infinity) <= eod).length;
  return { open: open.length, done: doneToday, total: open.length + doneToday, overdue: open.filter((t) => isOverdue(t, now)).length, next: open.slice(0, 3) };
}

/** New `order` values after a drag. Returns only the to-dos whose order changed. */
export function reorder(ids: string[], todos: Todo[]): { id: string; order: number }[] {
  const byId = new Map(todos.map((t) => [t.id, t]));
  const changes: { id: string; order: number }[] = [];
  ids.forEach((tid, i) => {
    const t = byId.get(tid);
    const order = (i + 1) * 1024;
    if (t && t.order !== order) changes.push({ id: tid, order });
  });
  return changes;
}

// ───────────── Backup / restore ─────────────

export const BACKUP_APP = "snapdeft-notes";
export const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.literal(1),
  exportedAt: z.string().max(40),
  notes: z.array(noteSchema).max(20_000),
  todos: z.array(todoSchema).max(50_000),
  lists: z.array(todoListSchema).max(200),
  settings: notesSettingsSchema.optional(),
});
export type Backup = z.infer<typeof backupSchema>;

export function makeBackup(data: { notes: Note[]; todos: Todo[]; lists: TodoList[]; settings?: NotesSettings }, now = new Date()): Backup {
  return { app: BACKUP_APP, version: 1, exportedAt: now.toISOString(), notes: data.notes, todos: data.todos, lists: data.lists, settings: data.settings };
}

/** Parses an imported file. Returns a friendly error instead of throwing. */
export function parseBackup(text: string): { ok: true; backup: Backup } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file isn't a valid backup (it's not JSON)." };
  }
  const r = backupSchema.safeParse(raw);
  if (!r.success) {
    const first = r.error.issues[0];
    if (first?.path[0] === "app") return { ok: false, error: "That file isn't a Snapdeft Notes backup." };
    return { ok: false, error: `This backup looks damaged (${first?.path.join(".") || "format"}: ${first?.message ?? "invalid"}).` };
  }
  return { ok: true, backup: r.data };
}

export type MergeStrategy = "merge" | "replace";

/**
 * Merge by id: new records are added, existing ones are replaced only when the backup copy is newer
 * (`updatedAt`). "replace" simply takes the backup.
 */
export function mergeRecords<T extends { id: string; updatedAt: number }>(existing: T[], incoming: T[], strategy: MergeStrategy) {
  if (strategy === "replace") return { result: incoming, added: incoming.length, updated: 0, skipped: 0 };
  const map = new Map(existing.map((r) => [r.id, r]));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const r of incoming) {
    const cur = map.get(r.id);
    if (!cur) {
      map.set(r.id, r);
      added++;
    } else if (r.updatedAt > cur.updatedAt) {
      map.set(r.id, r);
      updated++;
    } else skipped++;
  }
  return { result: [...map.values()], added, updated, skipped };
}

/** To-dos pointing at a list that no longer exists move to the default list. */
export function fixOrphans(todos: Todo[], lists: TodoList[]): Todo[] {
  const ids = new Set(lists.map((l) => l.id));
  return todos.map((t) => (ids.has(t.listId) ? t : { ...t, listId: DEFAULT_LIST_ID }));
}
