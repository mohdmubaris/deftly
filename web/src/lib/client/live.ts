"use client";
/**
 * Working together on a shared board. The board's words and layout go through a live database that only the
 * people on that board can open (firebase/database.rules.json decides, not this file). Photos and files never do.
 */
import { itemSchema, lineSchema, mergeBoards, type Board, type Item, type Line } from "@/lib/boards/model";
import { firebaseApp } from "./firebase";

export type Role = "view" | "edit";
export interface Access {
  owner: string;
  by: string;
  link?: Role;
  people?: Record<string, Role>;
}
export interface Person {
  key: string;
  name: string;
  color: string;
  x: number;
  y: number;
  /** Folder they are looking at. */
  f?: string;
  /** Cards they selected. */
  s: string[];
  /** Cards they are dragging right now. */
  d?: { i: string[]; x: number; y: number };
}
export type Me = { uid: string; email: string | null; name: string };

/** The few things we need from a live database. Real: Firebase. Local testing: a small stand-in on the dev server. */
export interface Tree {
  get(path: string): Promise<unknown>;
  update(changes: Record<string, unknown>): Promise<void>;
  children(path: string, on: (changed: Record<string, unknown>) => void, end: () => void): () => void;
  value(path: string, on: (v: unknown) => void): () => void;
  removeOnLeave(path: string): void;
}

const HUES = ["#d8404f", "#2f7fd6", "#2f9e62", "#7a5bd0", "#c77700", "#0e8f9c", "#c2418f", "#5b6b7a"];
export const colorFor = (key: string) => HUES[[...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
/** An email as a database key. Null when it isn't one we can use. */
export function personKey(email: string): string | null {
  const e = email.trim().toLowerCase();
  return /^[^\s@,#$/[\]]{1,64}@[^\s@,#$/[\]]+\.[^\s@,#$/[\]]{2,}$/.test(e) && e.length <= 254 ? e.replaceAll(".", ",") : null;
}
export const emailOf = (key: string) => key.replaceAll(",", ".");

let opened: Promise<Tree> | null = null;
export function openTree(getToken: () => Promise<string | null>): Promise<Tree> {
  opened ??= (firebaseApp() ? firebaseTree() : devTree(getToken)).catch((e) => {
    opened = null;
    throw e;
  });
  return opened;
}

async function firebaseTree(): Promise<Tree> {
  const url = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  if (!url) throw new Error("Sharing isn't available right now.");
  const f = await import("firebase/database");
  f.forceWebSockets();
  const db = f.getDatabase(firebaseApp()!, url);
  return {
    get: async (p) => (await f.get(f.ref(db, p))).val(),
    update: (c) => f.update(f.ref(db), c),
    children(p, on, end) {
      let batch: Record<string, unknown> | null = null;
      const add = (k: string | null, v: unknown) => {
        if (!k) return;
        if (!batch) {
          batch = {};
          queueMicrotask(() => {
            const b = batch!;
            batch = null;
            on(b);
          });
        }
        batch[k] = v;
      };
      const r = f.ref(db, p);
      const stop = [f.onChildAdded(r, (s) => add(s.key, s.val()), end), f.onChildChanged(r, (s) => add(s.key, s.val()), () => undefined), f.onChildRemoved(r, (s) => add(s.key, null), () => undefined)];
      return () => stop.forEach((x) => x());
    },
    value: (p, on) => f.onValue(f.ref(db, p), (s) => on(s.val()), () => undefined),
    removeOnLeave: (p) => void f.onDisconnect(f.ref(db, p)).remove(),
  };
}

/** Local testing only. The route behind it doesn't exist on the live site. */
async function devTree(getToken: () => Promise<string | null>): Promise<Tree> {
  const call = async (body: object, keepalive = false) => {
    const r = await fetch("/api/v1/dev-live", { method: "POST", keepalive, headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error("permission_denied");
    return ((await r.json()) as { value: unknown }).value ?? null;
  };
  const left: string[] = [];
  const get = (path: string) => call({ path });
  window.addEventListener("pagehide", () => left.length && void call({ update: Object.fromEntries(left.map((p) => [p, null])) }, true).catch(() => undefined));
  const poll = (path: string, on: (v: unknown) => void, end: () => void) => {
    let live = true;
    void (async () => {
      while (live) {
        try {
          const v = await get(path);
          if (live) on(v);
        } catch {
          if (live) end();
          return;
        }
        await new Promise((r) => setTimeout(r, 200));
      }
    })();
    return () => void (live = false);
  };
  return {
    get,
    value: (p, on) => poll(p, on, () => undefined),
    update: async (update) => void (await call({ update })),
    children(path, on, end) {
      let old: Record<string, unknown> = {};
      return poll(
        path,
        (v) => {
          const now = (v ?? {}) as Record<string, unknown>;
          const diff: Record<string, unknown> = {};
          for (const k of new Set([...Object.keys(old), ...Object.keys(now)])) if (old[k] !== now[k]) diff[k] = now[k] ?? null;
          old = now;
          if (Object.keys(diff).length) on(diff);
        },
        end,
      );
    },
    removeOnLeave: (p) => void left.push(p),
  };
}

// ───────── Who can open a board ─────────
/** What this person may do with a board, from the board's own access list. */
export async function roleOn(t: Tree, id: string, me: Me): Promise<{ role: Role | "owner"; by: string } | null> {
  const key = me.email && personKey(me.email);
  const read = (p: string) => t.get(`access/${id}/${p}`).catch(() => null);
  const [owner, by, link, mine] = await Promise.all([read("owner"), read("by"), read("link"), key ? read(`people/${key}`) : null]);
  if (!owner) return null;
  if (owner === me.uid) return { role: "owner", by: String(by) };
  const role = mine === "edit" || link === "edit" ? "edit" : mine || link ? "view" : null;
  return role && { role, by: String(by ?? "Someone") };
}
export async function readAccess(t: Tree, id: string): Promise<Access | null> {
  return (await t.get(`access/${id}`)) as Access | null;
}
/** Saves who can open the board. Invited people also find it under "Shared with me". */
export async function saveAccess(t: Tree, id: string, name: string, before: Access | null, next: Access) {
  const people = next.people && Object.keys(next.people).length ? next.people : undefined;
  const changes: Record<string, unknown> = { [`access/${id}`]: { owner: next.owner, by: next.by, ...(next.link ? { link: next.link } : {}), ...(people ? { people } : {}) } };
  for (const p of Object.keys(before?.people ?? {})) if (!people?.[p]) changes[`invited/${p}/${id}`] = null;
  for (const p of Object.keys(people ?? {})) changes[`invited/${p}/${id}`] = JSON.stringify({ n: name.slice(0, 120), by: next.by });
  await t.update(changes);
}
/** Ends sharing and removes the board from the live service. The owner's copy stays with them. */
export async function endSharing(t: Tree, id: string, access: Access | null) {
  await t.update({ [`access/${id}`]: null, [`boards/${id}`]: null, [`here/${id}`]: null, ...Object.fromEntries(Object.keys(access?.people ?? {}).map((p) => [`invited/${p}/${id}`, null])) });
}
export async function invitations(t: Tree, me: Me): Promise<{ id: string; name: string; by: string }[]> {
  const key = me.email && personKey(me.email);
  if (!key) return [];
  const all = ((await t.get(`invited/${key}`).catch(() => null)) ?? {}) as Record<string, string>;
  return Object.entries(all).flatMap(([id, v]) => {
    const j = parse(v) as { n?: unknown; by?: unknown } | null;
    return j ? [{ id, name: String(j.n ?? "Board").slice(0, 120), by: String(j.by ?? "Someone").slice(0, 80) }] : [];
  });
}

const parse = (v: unknown): unknown => {
  try {
    return typeof v === "string" ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

// ───────── The live board ─────────
export class Room {
  private items = new Map<string, Item>();
  private lines = new Map<string, Line>();
  private gone: Record<string, number> = {};
  private meta: { name: string; u: number } | null = null;
  private sentMeta = 0;
  private stop: (() => void)[] = [];
  private people = new Map<string, Person>();
  private local: Board | null = null;
  private timer = 0;
  private hereTimer = 0;
  private here: object | null = null;
  private closed = false;
  readonly me: string;

  constructor(
    private t: Tree,
    readonly id: string,
    me: Me,
    private canEdit: boolean,
    private on: { board: (merge: (cur: Board) => Board) => void; people: (p: Person[]) => void; ended: () => void; trouble: (bad: boolean) => void },
  ) {
    this.me = `${me.uid}~${Math.random().toString(36).slice(2, 10)}`;
    this.name = me.name.slice(0, 60);
  }
  private name: string;

  /** Joins what's here with what's there, then keeps both in step. */
  async start(board: Board) {
    const r = ((await this.t.get(`boards/${this.id}`)) ?? {}) as { items?: Record<string, unknown>; lines?: Record<string, unknown>; gone?: Record<string, unknown>; meta?: unknown };
    if (this.closed) return;
    this.take("items", r.items ?? {});
    this.take("lines", r.lines ?? {});
    this.take("gone", r.gone ?? {});
    this.takeMeta(r.meta);
    this.local = board;
    this.tell();
    const p = `boards/${this.id}`;
    const end = () => !this.closed && (this.close(), this.on.ended());
    for (const part of ["items", "lines", "gone"] as const) this.stop.push(this.t.children(`${p}/${part}`, (c) => (this.take(part, c), this.tell()), end));
    this.stop.push(this.t.value(`${p}/meta`, (v) => (this.takeMeta(v), this.tell())));
    this.stop.push(this.t.children(`here/${this.id}`, (c) => this.takePeople(c), () => undefined));
    this.t.removeOnLeave(`here/${this.id}/${this.me}`);
  }
  private take(part: "items" | "lines" | "gone", c: Record<string, unknown>) {
    for (const [k, v] of Object.entries(c)) {
      if (part === "gone") {
        if (typeof v === "number") this.gone[k] = v;
        else delete this.gone[k];
      } else if (part === "items") {
        // Checked like any outside data: another person's app wrote it.
        const i = itemSchema.safeParse(parse(v)).data;
        if (i && i.id === k) this.items.set(k, i);
        else this.items.delete(k);
      } else {
        const l = lineSchema.safeParse(parse(v)).data;
        if (l && l.id === k) this.lines.set(k, l);
        else this.lines.delete(k);
      }
    }
  }
  private takeMeta(v: unknown) {
    const m = parse(v) as { name?: unknown; u?: unknown } | null;
    if (typeof m?.name === "string" && typeof m.u === "number") this.meta = { name: m.name.slice(0, 120), u: m.u };
  }
  private tell() {
    const [items, lines, gone, meta] = [[...this.items.values()], [...this.lines.values()], { ...this.gone }, this.meta];
    this.on.board((cur) => {
      const there: Board = { ...cur, ...(meta ?? {}), items, lines, gone };
      // Someone who can only look always sees exactly what is shared.
      return this.canEdit ? mergeBoards(cur, there) : there;
    });
  }

  /** Sends what changed. Called on every edit; bundled so typing stays light. */
  push(b: Board) {
    this.local = b;
    if (!this.canEdit || this.closed || this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      void this.send();
    }, 90);
  }
  private async send() {
    const b = this.local;
    if (!b || this.closed) return;
    const c: Record<string, unknown> = {};
    const p = `boards/${this.id}`;
    for (const i of b.items) if ((this.items.get(i.id)?.u ?? -1) < i.u) (c[`${p}/items/${i.id}`] = JSON.stringify(i)), this.items.set(i.id, i), i.id in this.gone && ((c[`${p}/gone/${i.id}`] = null), delete this.gone[i.id]);
    for (const l of b.lines) if ((this.lines.get(l.id)?.u ?? -1) < l.u) (c[`${p}/lines/${l.id}`] = JSON.stringify(l)), this.lines.set(l.id, l), l.id in this.gone && ((c[`${p}/gone/${l.id}`] = null), delete this.gone[l.id]);
    for (const [k, at] of Object.entries(b.gone))
      if ((this.gone[k] ?? -1) < at) {
        c[`${p}/gone/${k}`] = this.gone[k] = at;
        if (this.items.delete(k)) c[`${p}/items/${k}`] = null;
        if (this.lines.delete(k)) c[`${p}/lines/${k}`] = null;
      }
    if ((this.meta?.u ?? -1) < b.u && this.sentMeta < b.u) {
      this.sentMeta = b.u;
      this.meta = { name: b.name, u: b.u };
      c[`${p}/meta`] = JSON.stringify(this.meta);
    }
    if (!Object.keys(c).length) return;
    try {
      await this.t.update(c);
      this.on.trouble(false);
    } catch {
      if (!this.closed) this.on.trouble(true);
    }
  }

  /** Shows the others where this person is and what they are doing. */
  presence(p: Omit<Person, "key" | "name" | "color">) {
    this.here = { n: this.name, x: Math.round(p.x), y: Math.round(p.y), s: p.s.slice(0, 40), ...(p.f ? { f: p.f } : {}), ...(p.d ? { d: { ...p.d, i: p.d.i.slice(0, 40) } } : {}) };
    if (this.hereTimer || this.closed) return;
    this.hereTimer = window.setTimeout(() => {
      this.hereTimer = 0;
      if (!this.closed) void this.t.update({ [`here/${this.id}/${this.me}`]: JSON.stringify(this.here) }).catch(() => undefined);
    }, 60);
  }
  private takePeople(c: Record<string, unknown>) {
    for (const [k, v] of Object.entries(c)) {
      if (k === this.me) continue;
      const j = parse(v) as { n?: unknown; x?: unknown; y?: unknown; f?: unknown; s?: unknown; d?: { i?: unknown; x?: unknown; y?: unknown } } | null;
      if (!j) {
        this.people.delete(k);
        continue;
      }
      const ids = (x: unknown) => (Array.isArray(x) ? x.filter((n): n is string => typeof n === "string").slice(0, 40) : []);
      const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
      this.people.set(k, { key: k, name: String(j.n || "Guest").slice(0, 60), color: colorFor(k.split("~")[0]), x: num(j.x), y: num(j.y), f: typeof j.f === "string" ? j.f : undefined, s: ids(j.s), d: j.d ? { i: ids(j.d.i), x: num(j.d.x), y: num(j.d.y) } : undefined });
    }
    this.on.people([...this.people.values()]);
  }

  close() {
    if (this.closed) return;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.hereTimer);
    if (this.timer) void this.send();
    this.closed = true;
    this.stop.forEach((x) => x());
    void this.t.update({ [`here/${this.id}/${this.me}`]: null }).catch(() => undefined);
  }
}
