import { KINDS, type TemplateId } from "./options";
import { z } from "zod";

/**
 * Boards: a free canvas with cards. Everything lives on the person's own device (and in their own
 * Google Drive if they connect it). Only a board they choose to share also goes through our live service,
 * so the people on it can work together; its photos and files stay in the Drive of whoever added them.
 * `u` is the time something last changed; merging two copies keeps the newer version of every card.
 */
export type Kind = (typeof KINDS)[number];
export const COLORS = ["plain", "yellow", "red", "green", "blue", "purple"] as const;
export type Color = (typeof COLORS)[number];

export const SHAPES = ["square", "circle", "diamond", "triangle", "hexagon", "star", "arrow", "divider"] as const;
export type Shape = (typeof SHAPES)[number];
export const FONTS = ["sans", "serif", "mono", "hand"] as const;

export { KINDS, TEMPLATES, type TemplateId } from "./options";

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
/** Everything a person can change about how a card looks. Anything left out follows the card's kind. */
export const styleSchema = z
  .object({
    px: z.number().min(8).max(200),
    font: z.enum(FONTS),
    wt: z.number().min(100).max(900),
    it: z.boolean(),
    un: z.boolean(),
    st: z.boolean(),
    al: z.enum(["start", "center", "end"]),
    va: z.enum(["top", "middle", "bottom"]),
    ink: hex,
    fill: z.union([hex, z.literal("none")]),
    line: hex,
    lw: z.number().min(0).max(12),
    r: z.number().min(0).max(80),
    sh: z.boolean(),
    op: z.number().min(10).max(100),
  })
  .partial();
export type Style = z.infer<typeof styleSchema>;

const id = z.string().regex(/^[\w-]{1,64}$/);
const at = z.number().int().min(0).max(8.64e15);
const pos = z.number().min(-1e6).max(1e6);
const side = z.number().min(24).max(1e5);
/** A photo or file. `d` is its id in the Drive of whoever added it, set once a shared board needs it. */
const fileRef = z.object({ id, name: z.string().max(300), type: z.string().max(200), size: z.number().min(0), d: z.string().regex(/^[\w-]{10,100}$/).optional() });
export type FileRef = z.infer<typeof fileRef>;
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
  checks: z.array(z.object({ id, t: z.string().max(500), d: z.boolean(), /** When to remind about it. */ r: at.optional() })).max(200).optional(),
  /** When to remind about this card. */
  r: at.optional(),
  file: fileRef.optional(),
  /** Attached to the card, under its content. */
  files: z.array(fileRef).max(20).optional(),
  st: styleSchema.optional(),
  shape: z.enum(SHAPES).optional(),
  /** The folder this card is in. */
  in: id.optional(),
  lock: z.boolean().optional(),
  tags: z.array(z.object({ t: z.string().min(1).max(40), c: z.enum(COLORS) })).max(8).optional(),
  /** Small notes left on the card. */
  memos: z.array(z.object({ id, t: z.string().min(1).max(500), by: z.string().max(80), at })).max(50).optional(),
  table: z.object({ cols: z.array(z.string().max(120)).min(1).max(20), rows: z.array(z.array(z.string().max(2000)).max(20)).max(500) }).optional(),
  url: z.string().max(2000).refine((v) => isWebUrl(v)).optional(),
});
export const lineSchema = z.object({ id, a: id, b: id, u: at, c: hex.optional(), dash: z.boolean().optional(), t: z.string().max(80).optional() });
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
  /** The owner is sharing it. */
  live: z.boolean().optional(),
  /** Someone else's board: who shared it, and what this person may do. */
  from: z.string().max(80).optional(),
  role: z.enum(["view", "edit"]).optional(),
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

const SIZE: Record<Kind, [number, number]> = { note: [220, 160], text: [280, 48], todo: [240, 168], image: [280, 200], file: [240, 80], link: [260, 88], table: [440, 208], group: [520, 400], folder: [200, 168], shape: [160, 160] };

export function newItem(kind: Kind, cx: number, cy: number, z: number, extra: Partial<Item> = {}, now = Date.now()): Item {
  const [w, h] = [extra.w ?? SIZE[kind][0], extra.h ?? SIZE[kind][1]];
  const base: Item = { id: newId(), kind, x: snap(cx - w / 2), y: snap(cy - h / 2), w, h, z, u: now };
  if (kind === "note") Object.assign(base, { text: "", color: "yellow" });
  if (kind === "text") Object.assign(base, { text: "", size: 2 });
  if (kind === "todo") Object.assign(base, { text: "", color: "plain", checks: [{ id: newId(), t: "", d: false }] });
  if (kind === "table") Object.assign(base, { text: "", table: { cols: ["Item", "Notes"], rows: [["", ""], ["", ""]] } });
  if (kind === "group") Object.assign(base, { text: "", color: "plain" });
  if (kind === "folder") Object.assign(base, { text: "", color: "blue" });
  if (kind === "shape") Object.assign(base, { text: "", shape: "square", color: "blue" });
  return { ...base, ...extra, w, h };
}

/** The full look of a card, with older boards' simple settings filled in. */
export function look(i: Item) {
  const mid = i.kind === "shape";
  return { px: { 1: 15, 2: 20, 3: 30 }[i.size ?? 1], font: "sans" as const, wt: i.bold || i.kind === "folder" ? 600 : 400, al: i.align ?? (mid ? "center" : "start"), va: mid ? ("middle" as const) : ("top" as const), op: 100, ...i.st };
}
/** Black or white, whichever can be read on this colour. */
export function inkOn(fill: string): string {
  const [r, g, b] = [1, 3, 5].map((n) => parseInt(fill.slice(n, n + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#1c1a17" : "#ffffff";
}
/** Every photo and file on a card. */
export const filesOf = (i: Item): FileRef[] => [...(i.file ? [i.file] : []), ...(i.files ?? [])];
export const ATTACH_ROW = 44;

/** What is in a folder, or on the board itself. A card whose folder is gone (someone else deleted it) shows on the board. */
export function itemsIn(items: Item[], folder: string | undefined): Item[] {
  if (folder) return items.filter((i) => i.in === folder);
  const folders = new Set(items.filter((i) => i.kind === "folder").map((i) => i.id));
  return items.filter((i) => !i.in || !folders.has(i.in));
}
/** The chosen cards and everything in their folders, however deep. */
export function withFolders(items: Item[], ids: ReadonlySet<string>): Set<string> {
  const all = new Set(ids);
  for (let n = -1; n !== all.size; ) {
    n = all.size;
    for (const i of items) if (i.in && all.has(i.in)) all.add(i.id);
  }
  return all;
}
/** Copies cards with everything in their folders, and the arrows between them. */
export function cloneItems(c: Content, ids: ReadonlySet<string>, dx: number, dy: number, z: number): { items: Item[]; lines: Line[] } {
  const all = withFolders(c.items, ids);
  const fresh = new Map([...all].map((k) => [k, newId()]));
  const items = c.items
    .filter((i) => all.has(i.id))
    .sort((a, b) => a.z - b.z)
    .map((i) => ({ ...i, id: fresh.get(i.id)!, z: z++, ...(ids.has(i.id) ? { x: i.x + dx, y: i.y + dy } : {}), ...(i.in && fresh.has(i.in) ? { in: fresh.get(i.in) } : {}), r: undefined, checks: i.checks?.map((k) => ({ id: newId(), t: k.t, d: k.d })) }));
  const lines = c.lines.filter((l) => all.has(l.a) && all.has(l.b)).map((l) => ({ ...l, id: newId(), a: fresh.get(l.a)!, b: fresh.get(l.b)! }));
  return { items, lines };
}
/** Puts cards in a folder (or back on the board), under what is already there, keeping their arrangement. */
export function moveInto(items: Item[], ids: ReadonlySet<string>, folder: string | undefined): Item[] {
  const moving = items.filter((i) => ids.has(i.id) && i.id !== folder);
  const box = bounds(moving);
  // A folder can't go inside itself.
  if (!box || (folder && withFolders(items, ids).has(folder))) return items;
  const there = bounds(itemsIn(items, folder).filter((i) => !ids.has(i.id)));
  const [dx, dy] = there ? [there.x - box.x, there.y + there.h + 32 - box.y] : [0, 0];
  return items.map((i) => (ids.has(i.id) && i.id !== folder ? { ...i, in: folder, x: i.x + dx, y: i.y + dy } : i));
}
export const newLine = (a: string, b: string): Line => ({ id: newId(), a, b, u: Date.now() });
export const snap = (n: number, step = 8) => Math.round(n / step) * step;

export const newBoard = (spaceId: string, name: string, content: Content = { items: [], lines: [] }, now = Date.now()): Board => ({ id: newId(), spaceId, name, u: now, createdAt: now, deletedAt: null, gone: {}, ...content });
export const newSpace = (name: string, color: Color, order: number, now = Date.now()): Space => ({ id: newId(), name, color, order, u: now, deletedAt: null });

/** Cards whose middle is inside a group move together with it. */
export function insideGroup(items: Item[], g: Item): Item[] {
  return items.filter((i) => {
    if (i.id === g.id || i.in !== g.in) return false;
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
    // Always later than the version it replaces, also when two people's clocks differ.
    return list.map((n) => {
      const o = was.get(n.id);
      return o === n ? n : { ...n, u: Math.max(now, (o?.u ?? 0) + 1, (b.gone[n.id] ?? -1) + 1) };
    });
  };
  const items = stamp(b.items, next.items);
  const have = new Set(items.map((i) => i.id));
  const lines = stamp(b.lines, next.lines.filter((l) => have.has(l.a) && have.has(l.b)));
  const kept = new Set([...have, ...lines.map((l) => l.id)]);
  const gone = { ...b.gone };
  for (const o of [...b.items, ...b.lines]) if (!kept.has(o.id)) gone[o.id] = Math.max(now, o.u + 1);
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
export const boardText = (b: Board) => [b.name, ...b.items.flatMap((i) => [i.text, i.url, i.file?.name, ...(i.files ?? []).map((f) => f.name), ...(i.tags ?? []).map((t) => t.t), ...(i.memos ?? []).map((m) => m.t), ...(i.checks ?? []).map((c) => c.t), ...(i.table ? [...i.table.cols, ...i.table.rows.flat()] : [])])].filter(Boolean).join("\n").toLowerCase();

// ───────── Starting points ─────────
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
export const textHeight = (text: string, w: number, px = 15) => {
  const [line, char] = [px * 1.5, px * 0.54];
  const lines = text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil((l.length * char) / Math.max(40, w - 32))), 0);
  return Math.ceil(lines * line) + 36;
};
export const rowHeight = (px = 15) => Math.max(36, Math.round(px * 1.7));
export const todoHeight = (n: number, px = 15) => 112 + n * rowHeight(px);
export const tableHeight = (n: number) => 132 + n * 37;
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
  const groups = items.filter((i) => i.kind === "group" || i.kind === "folder");
  const body = (i: Item): string => {
    if (i.kind === "todo") return [`To-do list: ${i.text || "Untitled"}`, ...(i.checks ?? []).filter((c) => c.t).map((c) => `- [${c.d ? "x" : " "}] ${c.t}${c.r ? ` (due ${new Date(c.r).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })})` : ""}`)].join("\n");
    if (i.kind === "table") return [`Table: ${i.text || "Untitled"}`, ...[i.table!.cols, ...i.table!.rows].map((r) => r.join(" | "))].join("\n");
    if (i.kind === "link") return `Link: ${i.text ?? ""} ${i.url ?? ""}`;
    if (i.file) return `File: ${i.file.name}`;
    return i.text ?? "";
  };
  const line = (i: Item) => [body(i), i.tags?.length && `Tags: ${i.tags.map((t) => t.t).join(", ")}`, i.files?.length && `Attached: ${i.files.map((f) => f.name).join(", ")}`, ...(i.memos ?? []).map((m) => `Note from ${m.by}: ${m.t}`)].filter(Boolean).join("\n");
  const used = new Set<string>();
  const parts = groups.map((g) => {
    const inside = (g.kind === "folder" ? items.filter((i) => i.in === g.id) : insideGroup(items, g)).filter((i) => !groups.includes(i));
    inside.forEach((i) => used.add(i.id));
    return [`## ${g.text || "Group"}`, ...inside.map(line)].join("\n");
  });
  return [...parts, ...items.filter((i) => !groups.includes(i) && !used.has(i.id)).map(line)].filter((t) => t.trim()).join("\n\n").slice(0, 100_000);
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
