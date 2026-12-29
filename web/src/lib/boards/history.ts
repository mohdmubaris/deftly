import { withContent, type Board, type Item, type Line } from "./model";

/** One undo step: only what this person changed, so undoing never throws away someone else's work on a shared board. */
export interface Step {
  key: string;
  at: number;
  items: Map<string, [Item?, Item?]>;
  lines: Map<string, [Line?, Line?]>;
  name?: [string, string];
}
export interface History {
  back: Step[];
  next: Step[];
}
export const noHistory: History = { back: [], next: [] };
const PAUSE = 1500;
const KEEP = 200;

function pairs<T extends { id: string }>(a: T[], b: T[]): Map<string, [T?, T?]> {
  const was = new Map(a.map((x) => [x.id, x]));
  const out = new Map<string, [T?, T?]>();
  for (const n of b) {
    const o = was.get(n.id);
    if (o !== n) out.set(n.id, [o, n]);
    was.delete(n.id);
  }
  for (const o of was.values()) out.set(o.id, [o, undefined]);
  return out;
}

/** Adds the change from `a` to `b`. Quick changes with the same key (typing, a slider) become one step. */
export function record(h: History, a: Board, b: Board, key = "", now = Date.now()): History {
  const step: Step = { key, at: now, items: pairs(a.items, b.items), lines: pairs(a.lines, b.lines), ...(a.name !== b.name ? { name: [a.name, b.name] as [string, string] } : {}) };
  if (!step.items.size && !step.lines.size && !step.name) return h;
  const last = h.back[h.back.length - 1];
  if (key && last?.key === key && now - last.at < PAUSE) {
    const join = <T>(x: Map<string, [T?, T?]>, y: Map<string, [T?, T?]>) => {
      const m = new Map(x);
      for (const [k, [was, is]] of y) m.set(k, [m.has(k) ? m.get(k)![0] : was, is]);
      return m;
    };
    const name = step.name ? ([last.name?.[0] ?? step.name[0], step.name[1]] as [string, string]) : last.name;
    return { back: [...h.back.slice(0, -1), { key, at: now, items: join(last.items, step.items), lines: join(last.lines, step.lines), name }], next: [] };
  }
  return { back: [...h.back.slice(1 - KEEP), step], next: [] };
}

function apply<T extends { id: string }>(list: T[], change: Map<string, [T?, T?]>, to: 0 | 1): T[] {
  const m = new Map(list.map((x) => [x.id, x]));
  for (const [id, pair] of change) {
    const want = pair[to];
    const other = pair[to === 0 ? 1 : 0];
    const cur = m.get(id);
    if (!want) m.delete(id);
    else if (!other) m.set(id, want);
    else if (cur) {
      // Only the parts this step changed, so a friend's edit to the same card stays.
      const next = { ...cur } as Record<string, unknown>;
      const [w, o] = [want as Record<string, unknown>, other as Record<string, unknown>];
      for (const k of new Set([...Object.keys(w), ...Object.keys(o)])) {
        if (k === "u" || w[k] === o[k]) continue;
        if (w[k] === undefined) delete next[k];
        else next[k] = w[k];
      }
      m.set(id, next as T);
    }
  }
  return [...m.values()];
}

/** Undo ("back") or redo ("next"). */
export function travel(b: Board, h: History, dir: "back" | "next", now = Date.now()): { board: Board; history: History } | null {
  const step = h[dir][h[dir].length - 1];
  if (!step) return null;
  const to = dir === "back" ? 0 : 1;
  let board = withContent(b, { items: apply(b.items, step.items, to), lines: apply(b.lines, step.lines, to) }, now);
  if (step.name) board = { ...board, name: step.name[to], u: Math.max(now, b.u + 1) };
  const rest = h[dir].slice(0, -1);
  const done = { ...step, at: 0 };
  return { board, history: dir === "back" ? { back: rest, next: [...h.next, done] } : { next: rest, back: [...h.back, done] } };
}
