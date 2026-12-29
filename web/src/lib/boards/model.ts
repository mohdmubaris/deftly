import { z } from "zod";

/**
 * Boards: a free canvas with cards. Everything lives on the person's own device (and in their own
 * Google Drive if they connect it), never on Snapdeft's servers.
 * `u` is the time something last changed; merging two copies keeps the newer version of every card.
 */
export const KINDS = ["note", "text", "todo", "image", "file", "link", "table", "group"] as const;
export type Kind = (typeof KINDS)[number];
export const COLORS = ["plain", "yellow", "red", "green", "blue", "purple"] as const;
export type Color = (typeof COLORS)[number];

const id = z.string().regex(/^[\w-]{1,64}$/);
const at = z.number().int().min(0).max(8.64e15);
const pos = z.number().min(-1e6).max(1e6);
const side = z.number().min(24).max(1e5);
export const itemSchema = z.object({
  id,
  kind: z.enum(KINDS),
  x: pos,
  y: pos,
  w: side,
  h: side,
  z: z.number().min(-1e9).max(1e9),
  u: at,
  text: z.string().max(20_000).optional(),
  color: z.enum(COLORS).optional(),
  size: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  bold: z.boolean().optional(),
  align: z.enum(["start", "center"]).optional(),
  checks: z.array(z.object({ id, t: z.string().max(500), d: z.boolean() })).max(200).optional(),
  file: z.object({ id, name: z.string().max(300), type: z.string().max(200), size: z.number().min(0) }).optional(),
  table: z.object({ cols: z.array(z.string().max(120)).min(1).max(20), rows: z.array(z.array(z.string().max(2000)).max(20)).max(500) }).optional(),
  url: z.string().max(2000).refine((v) => isWebUrl(v)).optional(),
});
export const lineSchema = z.object({ id, a: id, b: id, u: at });
export const boardSchema = z.object({
  id,
  spaceId: id,
  name: z.string().max(120),
  u: at,
  createdAt: at,
  deletedAt: at.nullable(),
  items: z.array(itemSchema).max(3000),
  lines: z.array(lineSchema).max(3000),
  /** Removed cards and lines, so a delete on one device isn't undone by another. */
  gone: z.record(z.string(), at),
});
export const spaceSchema = z.object({ id, name: z.string().max(60), color: z.enum(COLORS), order: z.number(), u: at, deletedAt: at.nullable() });

export type Item = z.infer<typeof itemSchema>;
export type Line = z.infer<typeof lineSchema>;
export type Board = z.infer<typeof boardSchema>;
export type Space = z.infer<typeof spaceSchema>;
export type Content = Pick<Board, "items" | "lines">;

export const newId = () => crypto.randomUUID();

/** Only web addresses may be opened from a card. */
export function isWebUrl(v: string): boolean {
  try {
    return /^https?:$/.test(new URL(v).protocol);
  } catch {
    return false;
  }
}
/** "example.com/page" → "https://example.com/page"; null when it isn't an address. */
export function toUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v || /\s/.test(v)) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[\w.-]+:\d+/.test(v) ? v : `https://${v}`;
  return isWebUrl(full) && /\.[a-z0-9-]{2,}$|^localhost$/i.test(new URL(full).hostname) ? new URL(full).href : null;
}

const SIZE: Record<Kind, [number, number]> = { note: [220, 160], text: [280, 48], todo: [240, 168], image: [280, 200], file: [240, 80], link: [260, 88], table: [440, 200], group: [520, 400] };

export function newItem(kind: Kind, cx: number, cy: number, z: number, extra: Partial<Item> = {}, now = Date.now()): Item {
  const [w, h] = [extra.w ?? SIZE[kind][0], extra.h ?? SIZE[kind][1]];
  const base: Item = { id: newId(), kind, x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, z, u: now };
  if (kind === "note") Object.assign(base, { text: "", color: "yellow" });
  if (kind === "text") Object.assign(base, { text: "", size: 2 });
  if (kind === "todo") Object.assign(base, { text: "", color: "plain", checks: [{ id: newId(), t: "", d: false }] });
  if (kind === "table") Object.assign(base, { text: "", table: { cols: ["Item", "Notes"], rows: [["", ""], ["", ""]] } });
  if (kind === "group") Object.assign(base, { text: "", color: "plain" });
  return { ...base, ...extra, w, h };
}
export const newLine = (a: string, b: string): Line => ({ id: newId(), a, b, u: Date.now() });
export const snap = (n: number, step = 8) => Math.round(n / step) * step;

export const newBoard = (spaceId: string, name: string, content: Content = { items: [], lines: [] }, now = Date.now()): Board => ({ id: newId(), spaceId, name, u: now, createdAt: now, deletedAt: null, gone: {}, ...content });
export const newSpace = (name: string, color: Color, order: number, now = Date.now()): Space => ({ id: newId(), name, color, order, u: now, deletedAt: null });

/** Cards whose middle is inside a group move together with it. */
export function insideGroup(items: Item[], g: Item): Item[] {
  return items.filter((i) => {
    if (i.id === g.id) return false;
    const cx = i.x + i.w / 2;
    const cy = i.y + i.h / 2;
    const inside = cx > g.x && cx < g.x + g.w && cy > g.y && cy < g.y + g.h;
    return inside && (i.kind !== "group" || i.w * i.h < g.w * g.h);
  });
}

export function bounds(items: Pick<Item, "x" | "y" | "w" | "h">[]) {
  if (!items.length) return null;
  const x = Math.min(...items.map((i) => i.x));
  const y = Math.min(...items.map((i) => i.y));
  return { x, y, w: Math.max(...items.map((i) => i.x + i.w)) - x, h: Math.max(...items.map((i) => i.y + i.h)) - y };
}

/** Replaces the cards and lines, stamping what changed and remembering what was removed. Used by every edit and by undo. */
export function withContent(b: Board, next: Content, now = Date.now()): Board {
  const stamp = <T extends { id: string; u: number }>(old: T[], list: T[]) => {
    const was = new Map(old.map((o) => [o.id, o]));
    return list.map((n) => (was.get(n.id) === n ? n : { ...n, u: now }));
  };
  const items = stamp(b.items, next.items);
  const have = new Set(items.map((i) => i.id));
  const lines = stamp(b.lines, next.lines.filter((l) => have.has(l.a) && have.has(l.b)));
  const kept = new Set([...have, ...lines.map((l) => l.id)]);
  const gone = { ...b.gone };
  for (const o of [...b.items, ...b.lines]) if (!kept.has(o.id)) gone[o.id] = now;
  for (const k of kept) delete gone[k];
  return { ...b, items, lines, gone };
}

/** Joins two copies of the same board: the newer version of every card wins, and deletes stick. */
export function mergeBoards(a: Board, b: Board): Board {
  const meta = b.u > a.u ? b : a;
  const gone = { ...a.gone };
  for (const [k, v] of Object.entries(b.gone)) gone[k] = Math.max(gone[k] ?? 0, v);
  const join = <T extends { id: string; u: number }>(x: T[], y: T[]) => {
    const m = new Map(x.map((i) => [i.id, i]));
    for (const i of y) if ((m.get(i.id)?.u ?? -1) < i.u) m.set(i.id, i);
    return [...m.values()].filter((i) => (gone[i.id] ?? -1) < i.u);
  };
  const items = join(a.items, b.items);
  const have = new Set(items.map((i) => i.id));
  return { ...meta, createdAt: Math.min(a.createdAt, b.createdAt), items, lines: join(a.lines, b.lines).filter((l) => have.has(l.a) && have.has(l.b)), gone };
}
export function mergeSpaces(a: Space[], b: Space[]): Space[] {
  const m = new Map(a.map((s) => [s.id, s]));
  for (const s of b) if ((m.get(s.id)?.u ?? -1) < s.u) m.set(s.id, s);
  return [...m.values()].sort((x, y) => x.order - y.order || (x.id < y.id ? -1 : 1));
}

/** Same text for the same content on every device, so unchanged boards aren't sent again. */
export function version(parts: { id: string; u: number }[], gone: Record<string, number> = {}): string {
  const s = [...parts.map((p) => `${p.id}:${p.u}`), ...Object.entries(gone).map(([k, v]) => `-${k}:${v}`)].sort().join("|");
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 ^ s.charCodeAt(i), 0x5bd1e995);
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}
export const boardVersion = (b: Board) => version([{ id: b.id, u: b.u }, ...b.items, ...b.lines], b.gone);

/** Everything written on a board, for search. */
export const boardText = (b: Board) => [b.name, ...b.items.flatMap((i) => [i.text, i.url, i.file?.name, ...(i.checks ?? []).map((c) => c.t), ...(i.table ? [...i.table.cols, ...i.table.rows.flat()] : [])])].filter(Boolean).join("\n").toLowerCase();

// ───────── Starting points ─────────
export const TEMPLATES = [
  { id: "blank", name: "Empty board", hint: "Start from scratch" },
  { id: "client", name: "Client project", hint: "Brief, tasks, files and links" },
  { id: "week", name: "Week plan", hint: "To do, doing and done" },
  { id: "ideas", name: "Ideas", hint: "Collect photos and thoughts" },
] as const;
export type TemplateId = (typeof TEMPLATES)[number]["id"];

export function template(t: TemplateId, now = Date.now()): Content {
  let z = 1;
  const at = (kind: Kind, x: number, y: number, extra: Partial<Item> = {}): Item => ({ ...newItem(kind, 0, 0, z++, extra, now), x, y });
  const list = (...t: string[]) => t.map((s) => ({ id: newId(), t: s, d: false }));
  if (t === "client") {
    const brief = at("note", 24, 72, { text: "What does the client need?\nBudget and deadline", w: 256, h: 160 });
    const tasks = at("todo", 24, 256, { text: "Tasks", w: 256, h: 200, checks: list("Send the offer", "First draft", "Final files") });
    return {
      items: [
        at("group", 0, 0, { text: "Project", w: 304, h: 480, color: "blue" }),
        at("group", 336, 0, { text: "Files and photos", w: 304, h: 480, color: "green" }),
        at("group", 672, 0, { text: "Links and contacts", w: 304, h: 480, color: "purple" }),
        brief,
        tasks,
        at("note", 360, 72, { text: "Drop files and photos here", w: 256, h: 96, color: "plain" }),
        at("note", 696, 72, { text: "Name, phone and email", w: 256, h: 120, color: "plain" }),
      ],
      lines: [],
    };
  }
  if (t === "week")
    return {
      items: [
        at("group", 0, 0, { text: "To do", w: 288, h: 480, color: "red" }),
        at("group", 320, 0, { text: "Doing", w: 288, h: 480, color: "yellow" }),
        at("group", 640, 0, { text: "Done", w: 288, h: 480, color: "green" }),
        at("note", 24, 72, { text: "Drag me to Doing", w: 240, h: 96 }),
        at("note", 24, 184, { text: "Then to Done", w: 240, h: 96 }),
      ],
      lines: [],
    };
  if (t === "ideas") {
    const main = at("note", 256, 128, { text: "Main idea", size: 3, align: "center", w: 224, h: 120 });
    const one = at("note", 0, 0, { text: "A thought", color: "blue", w: 184, h: 104 });
    const two = at("note", 552, 0, { text: "Another one", color: "green", w: 184, h: 104 });
    const three = at("note", 280, 328, { text: "Add a photo next to me", color: "red", w: 184, h: 104 });
    return { items: [main, one, two, three], lines: [one, two, three].map((i) => ({ id: newId(), a: main.id, b: i.id, u: now })) };
  }
  return { items: [], lines: [] };
}

/** Height a card needs so its text isn't cut off. */
export const textHeight = (text: string, w: number, size: 1 | 2 | 3 = 1) => {
  const [line, char] = ([[24, 8], [30, 11], [40, 16]] as const)[size - 1];
  const lines = text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * char) / Math.max(40, w - 32))), 0);
  return lines * line + 36;
};
export const todoHeight = (n: number) => 112 + n * 36;
export const tableHeight = (n: number) => 96 + n * 36;
export const tableWidth = (cols: number) => Math.max(320, Math.min(1000, cols * 150));

// ───────── AI ─────────
export const AI_ACTIONS = ["table", "todo", "summary", "ideas", "write", "board"] as const;
export type AiAction = (typeof AI_ACTIONS)[number];
export const boardAiRequest = z.object({
  action: z.enum(AI_ACTIONS),
  text: z.string().max(100_000),
  /** What the person typed, for "write" and "board". */
  ask: z.string().max(1000).default(""),
});
const s = (max: number) => z.string().transform((v) => v.trim().slice(0, max));
export const AI_RESULT = {
  table: z.object({ title: s(120), columns: z.array(s(120)).min(1).transform((c) => c.slice(0, 12)), rows: z.array(z.array(s(500))).transform((r) => r.slice(0, 200)) }),
  todo: z.object({ title: s(120), items: z.array(s(300)).transform((i) => i.filter(Boolean).slice(0, 60)) }),
  summary: z.object({ title: s(120), text: s(4000) }),
  ideas: z.object({ ideas: z.array(s(300)).transform((i) => i.filter(Boolean).slice(0, 8)) }),
  write: z.object({ text: s(12_000) }),
  board: z.object({
    title: s(80),
    groups: z.array(z.object({ name: s(80), notes: z.array(s(500)), tasks: z.array(s(200)) })).transform((g) => g.slice(0, 6)),
  }),
};
export type AiResult = { [K in AiAction]: { action: K; result: z.infer<(typeof AI_RESULT)[K]> } }[AiAction];

/** Text of some cards, as the AI reads it. */
export function describe(items: Item[]): string {
  const groups = items.filter((i) => i.kind === "group");
  const line = (i: Item): string => {
    if (i.kind === "todo") return [`To-do list: ${i.text || "Untitled"}`, ...(i.checks ?? []).filter((c) => c.t).map((c) => `- [${c.d ? "x" : " "}] ${c.t}`)].join("\n");
    if (i.kind === "table") return [`Table: ${i.text || "Untitled"}`, ...[i.table!.cols, ...i.table!.rows].map((r) => r.join(" | "))].join("\n");
    if (i.kind === "link") return `Link: ${i.text ?? ""} ${i.url ?? ""}`;
    if (i.file) return `File: ${i.file.name}`;
    return i.text ?? "";
  };
  const used = new Set<string>();
  const parts = groups.map((g) => {
    const inside = insideGroup(items, g).filter((i) => i.kind !== "group");
    inside.forEach((i) => used.add(i.id));
    return [`## ${g.text || "Group"}`, ...inside.map(line)].join("\n");
  });
  return [...parts, ...items.filter((i) => i.kind !== "group" && !used.has(i.id)).map(line)].filter((t) => t.trim()).join("\n\n").slice(0, 100_000);
}

/** Turns an AI answer into cards, starting at (x, y). */
export function aiItems(a: AiResult, x: number, y: number, z0: number): Item[] {
  const now = Date.now();
  let zi = z0;
  const put = (kind: Kind, px: number, py: number, extra: Partial<Item>): Item => ({ ...newItem(kind, 0, 0, zi++, extra, now), x: px, y: py });
  const checks = (t: string[]) => t.map((v) => ({ id: newId(), t: v, d: false }));
  switch (a.action) {
    case "table": {
      const { columns, rows, title } = a.result;
      return [put("table", x, y, { text: title, table: { cols: columns, rows: rows.map((r) => columns.map((_, i) => r[i] ?? "")) }, w: tableWidth(columns.length), h: tableHeight(rows.length) })];
    }
    case "todo":
      return [put("todo", x, y, { text: a.result.title, checks: checks(a.result.items), w: 304, h: todoHeight(a.result.items.length) })];
    case "summary": {
      const text = [a.result.title, a.result.text].filter(Boolean).join("\n\n");
      return [put("note", x, y, { text, color: "blue", w: 336, h: textHeight(text, 336) })];
    }
    case "ideas":
      return a.result.ideas.map((t, i) => put("note", x + (i % 2) * 240, y + Math.floor(i / 2) * 144, { text: t, color: (["yellow", "green", "blue", "purple"] as const)[i % 4], w: 224, h: Math.max(128, textHeight(t, 224)) }));
    case "write":
      return [put("note", x, y, { text: a.result.text, color: "plain", w: 360, h: textHeight(a.result.text, 360) })];
    case "board":
      return a.result.groups.flatMap((g, n) => {
        const gx = x + n * 336;
        let cy = y + 72;
        const inside: Item[] = [];
        for (const t of g.notes.filter(Boolean).slice(0, 6)) {
          const h = textHeight(t, 256);
          inside.push(put("note", gx + 24, cy, { text: t, w: 256, h }));
          cy += h + 16;
        }
        const tasks = g.tasks.filter(Boolean).slice(0, 12);
        if (tasks.length) {
          const h = todoHeight(tasks.length);
          inside.push(put("todo", gx + 24, cy, { text: "To do", checks: checks(tasks), w: 256, h }));
          cy += h + 16;
        }
        return [put("group", gx, y, { text: g.name, color: (["blue", "green", "purple", "yellow", "red", "plain"] as const)[n % 6], w: 304, h: Math.max(200, cy - y + 8) }), ...inside];
      });
  }
}

/** To-do lists and tables as spreadsheet pages. */
export function sheetsOf(items: Item[]): { name: string; cols: string[]; rows: string[][] }[] {
  return items.flatMap((i) => {
    if (i.kind === "todo") return [{ name: i.text || "To-do", cols: ["Task", "Done"], rows: (i.checks ?? []).filter((c) => c.t).map((c) => [c.t, c.d ? "Yes" : "No"]) }];
    if (i.kind === "table") return [{ name: i.text || "Table", cols: i.table!.cols, rows: i.table!.rows.filter((r) => r.some(Boolean)) }];
    return [];
  });
}
