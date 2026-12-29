import { z } from "zod";
import { COLORS, newId, newItem, tableHeight, tableWidth, textHeight, todoHeight, toUrl, type Color, type Item, type Kind } from "./model";

// ───────── Bringing in a board from Notion, Trello, Miro or any other app ─────────
export const IMPORT_MODES = ["same", "better"] as const;
export type ImportMode = (typeof IMPORT_MODES)[number];
export const MAX_SHOTS = 4;
export const MAX_EXPORT_TEXT = 40_000;
export const importRequest = z.object({
  mode: z.enum(IMPORT_MODES),
  images: z.array(z.object({ type: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().min(40).max(4_000_000).regex(/^[A-Za-z0-9+/]+=*$/) })).max(MAX_SHOTS),
  text: z.string().max(MAX_EXPORT_TEXT).default(""),
});
export type ImportRequest = z.infer<typeof importRequest>;

const s = (max: number) => z.string().transform((v) => v.trim().slice(0, max));
const color = z.enum(COLORS).catch("plain");
const list = <T extends z.ZodType>(t: T, max: number) => z.array(t).transform((l) => l.slice(0, max));
export const importResult = z.object({
  title: s(80),
  groups: list(
    z.object({
      name: s(80),
      color,
      row: z.number(),
      across: z.number(),
      cards: list(
        z.object({
          kind: z.enum(["note", "text", "todo", "table", "link"]),
          color: color.default("plain"),
          title: s(200),
          text: s(4000).default(""),
          tasks: list(z.object({ text: s(300), done: z.boolean() }), 60).default([]),
          columns: list(s(120), 12).default([]),
          rows: list(list(s(500), 12), 100).default([]),
          url: s(2000).default(""),
          tags: list(z.object({ name: s(40), color }), 8).default([]),
        }),
        40,
      ),
    }),
    24,
  ),
});
export type ImportResult = z.infer<typeof importResult>;

const [CARD, PAD, GAP] = [264, 24, 16];
/** Lays the copied board out: sections in rows as in the original, cards stacked or side by side inside them. */
export function importItems(a: ImportResult, x: number, y: number, z0: number): Item[] {
  const now = Date.now();
  let zi = z0;
  const out: Item[] = [];
  const rows = new Map<number, ImportResult["groups"]>();
  for (const g of a.groups) rows.set(g.row, [...(rows.get(g.row) ?? []), g]);
  let top = y;
  for (const r of [...rows.keys()].sort((p, q) => p - q)) {
    let left = x;
    let tallest = 0;
    for (const g of rows.get(r)!) {
      const cards = g.cards.flatMap((c) => card(c));
      if (!cards.length && !g.name) continue;
      const n = Math.max(1, Math.min(4, Math.round(g.across) || 1, cards.length || 1));
      // Wide tables get a line of their own; other cards go to the shortest column.
      const inner = Math.max(n * CARD + (n - 1) * GAP, ...cards.map((c) => c.w));
      const ends = Array.from({ length: n }, () => top + 72);
      const made: Item[] = [];
      for (const c of cards) {
        const wide = c.w > CARD;
        const col = ends.indexOf(Math.min(...ends));
        const py = wide ? Math.max(...ends) : ends[col];
        made.push({ ...newItem(c.kind, 0, 0, 0, c.extra, now), w: c.w, h: c.h, x: left + PAD + (wide ? 0 : col * (CARD + GAP)), y: py });
        if (wide) ends.fill(py + c.h + GAP);
        else ends[col] = py + c.h + GAP;
      }
      const [w, h] = [inner + PAD * 2, Math.max(200, Math.max(...ends) - top + 8)];
      out.push({ ...newItem("group", 0, 0, zi++, { text: g.name, color: g.color }, now), x: left, y: top, w, h });
      for (const m of made) out.push({ ...m, z: zi++ });
      left += w + 32;
      tallest = Math.max(tallest, h);
    }
    top += tallest + (tallest ? 32 : 0);
  }
  return out;
}
type Card = ImportResult["groups"][number]["cards"][number];
function card(c: Card): { kind: Kind; w: number; h: number; extra: Partial<Item> }[] {
  const seen = new Set<string>();
  const tags = c.tags.filter((t) => t.name && !seen.has(t.name) && seen.add(t.name)).map((t) => ({ t: t.name, c: t.color as Color }));
  const extra: Partial<Item> = { color: c.color, ...(tags.length ? { tags } : {}) };
  const words = [c.title, c.text].filter(Boolean).join("\n");
  const tasks = c.tasks.filter((t) => t.text);
  const out: ReturnType<typeof card> = [];
  const url = c.url ? toUrl(c.url) : null;
  if (c.kind === "table" && c.columns.length) {
    out.push({ kind: "table", w: tableWidth(c.columns.length), h: tableHeight(c.rows.length), extra: { ...extra, text: c.title, table: { cols: c.columns, rows: c.rows.map((r) => c.columns.map((_, i) => r[i] ?? "")) } } });
  } else if (tasks.length) {
    if (c.text) out.push({ kind: "note", w: CARD, h: textHeight(c.text, CARD), extra: { color: c.color, text: c.text } });
    out.push({ kind: "todo", w: CARD, h: todoHeight(tasks.length), extra: { ...extra, text: c.title || "To do", checks: tasks.map((t) => ({ id: newId(), t: t.text, d: t.done })) } });
  } else if (url) {
    out.push({ kind: "link", w: CARD, h: 88, extra: { ...extra, url, text: c.title || c.text.slice(0, 200) || new URL(url).hostname } });
  } else if (words) {
    const plain = c.kind === "text";
    out.push({ kind: plain ? "text" : "note", w: CARD, h: Math.max(plain ? 48 : 72, textHeight(words, CARD)), extra: { ...extra, text: words } });
  }
  return out;
}
