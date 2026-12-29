"use client";
/** Boards storage: this browser's IndexedDB, one database per account so people sharing a computer never see each other's boards. */
import { boardSchema, mergeBoards, mergeSpaces, newSpace, spaceSchema, type Board, type Space } from "@/lib/boards/model";

export interface BoardFile {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  /** Smaller picture for the canvas, so big photos stay smooth on phones. */
  preview?: Blob;
}
type Store = "boards" | "spaces" | "files";

export const boardsDbName = (uid: string) => `snapdeft-boards-${uid}`;
const EVENT = "snapdeft:boards-change";
const TAB = Math.random().toString(36).slice(2);

export class BoardsDb {
  private open: Promise<IDBDatabase> | null = null;
  constructor(readonly uid: string) {}

  private db(): Promise<IDBDatabase> {
    if (typeof indexedDB === "undefined") return Promise.reject(new Error("This browser can't keep boards on this device."));
    this.open ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(boardsDbName(this.uid), 1);
      req.onupgradeneeded = () => (["boards", "spaces", "files"] as Store[]).forEach((s) => req.result.createObjectStore(s, { keyPath: "id" }));
      req.onsuccess = () => {
        req.result.onversionchange = () => {
          req.result.close();
          this.open = null;
        };
        resolve(req.result);
      };
      req.onerror = () => {
        this.open = null;
        reject(req.error ?? new Error("Couldn't open your boards"));
      };
    });
    return this.open;
  }
  private async run<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const d = await this.db();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode);
      const r = fn(t.objectStore(store));
      t.oncomplete = () => resolve(r ? r.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error?.name === "QuotaExceededError" ? new Error("This device is out of space. Free some up and try again.") : (t.error ?? new Error("Couldn't save")));
    });
  }

  async boards(): Promise<Board[]> {
    return ((await this.run<Board[]>("boards", "readonly", (s) => s.getAll())) ?? []).sort((a, b) => lastEdit(b) - lastEdit(a));
  }
  board(id: string) {
    return this.run<Board>("boards", "readonly", (s) => s.get(id));
  }
  /** Saves, joined with whatever another tab or a sync saved meanwhile. */
  async putBoard(b: Board): Promise<Board> {
    const d = await this.db();
    const saved = await new Promise<Board>((resolve, reject) => {
      const t = d.transaction("boards", "readwrite");
      const s = t.objectStore("boards");
      let out = b;
      const get = s.get(b.id);
      get.onsuccess = () => {
        const old = get.result as Board | undefined;
        out = old ? mergeBoards(old, b) : b;
        s.put(out);
      };
      t.oncomplete = () => resolve(out);
      t.onabort = t.onerror = () => reject(t.error?.name === "QuotaExceededError" ? new Error("This device is out of space. Free some up and try again.") : (t.error ?? new Error("Couldn't save")));
    });
    this.changed();
    return saved;
  }
  async spaces(): Promise<Space[]> {
    const all = mergeSpaces((await this.run<Space[]>("spaces", "readonly", (s) => s.getAll())) ?? [], []);
    if (all.some((s) => !s.deletedAt)) return all;
    // The first space has the same id on every device, so connecting Drive later doesn't make two of them.
    const first: Space = { ...newSpace("My space", "yellow", 0, all.length ? Date.now() : 1), id: "home" };
    await this.run("spaces", "readwrite", (s) => void s.put(first));
    return mergeSpaces(all, [first]);
  }
  async putSpaces(list: Space[]) {
    await this.run("spaces", "readwrite", (s) => void list.forEach((x) => s.put(x)));
    this.changed();
  }
  file(id: string) {
    return this.run<BoardFile>("files", "readonly", (s) => s.get(id));
  }
  async fileIds(): Promise<Set<string>> {
    return new Set(((await this.run<IDBValidKey[]>("files", "readonly", (s) => s.getAllKeys())) ?? []) as string[]);
  }
  async putFile(f: BoardFile) {
    await this.run("files", "readwrite", (s) => void s.put(f));
  }

  private changed() {
    window.dispatchEvent(new CustomEvent(EVENT));
    try {
      const c = new BroadcastChannel(boardsDbName(this.uid));
      c.postMessage(TAB);
      c.close();
    } catch {
      /* older browser: other tabs catch up when reopened */
    }
  }
  /** Tells when boards change here or in another tab. */
  onChange(cb: () => void): () => void {
    window.addEventListener(EVENT, cb);
    const c = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(boardsDbName(this.uid));
    if (c) c.onmessage = (e) => e.data !== TAB && cb();
    return () => {
      window.removeEventListener(EVENT, cb);
      c?.close();
    };
  }
}

export const lastEdit = (b: Board) => Math.max(b.u, ...b.items.map((i) => i.u));

/** Turns a picked file into something a board can keep. Pictures also get a light copy for the canvas. */
export async function readBoardFile(file: File): Promise<{ file: BoardFile; image: { w: number; h: number } | null }> {
  if (file.size > MAX_FILE) throw new Error(`${file.name} is too big. Files can be up to 100 MB.`);
  const rec: BoardFile = { id: crypto.randomUUID(), name: file.name || "Photo", type: file.type || "application/octet-stream", size: file.size, blob: file };
  if (!file.type.startsWith("image/")) return { file: rec, image: null };
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [img.naturalWidth || 400, img.naturalHeight || 300];
    const scale = Math.min(1, 1600 / Math.max(w, h));
    if (scale < 1) {
      const c = document.createElement("canvas");
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      rec.preview = (await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.86))) ?? undefined;
    }
    return { file: rec, image: { w, h } };
  } catch {
    return { file: rec, image: null }; // a picture this browser can't show becomes a file card
  } finally {
    URL.revokeObjectURL(url);
  }
}
export const MAX_FILE = 100 * 1024 * 1024;

// ───────── Backup file (works without Google) ─────────
export async function exportBoards(db: BoardsDb): Promise<Blob> {
  const { zipSync, strToU8 } = await import("fflate");
  const [boards, spaces] = await Promise.all([db.boards(), db.spaces()]);
  const out: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = { "boards.json": strToU8(JSON.stringify({ app: "snapdeft-boards", v: 1, boards, spaces })) };
  for (const id of await db.fileIds()) {
    const f = await db.file(id);
    if (f) out[`files/${id}`] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  }
  return new Blob([zipSync(out) as BlobPart], { type: "application/zip" });
}
export async function importBoards(db: BoardsDb, zip: Blob): Promise<number> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const bad = new Error("That file isn't a Snapdeft boards backup.");
  let files: Record<string, Uint8Array>;
  let raw: { app?: string; boards?: unknown[]; spaces?: unknown[] };
  try {
    files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    raw = JSON.parse(strFromU8(files["boards.json"]));
  } catch {
    throw bad;
  }
  if (raw.app !== "snapdeft-boards") throw bad;
  const boards = (raw.boards ?? []).flatMap((b) => boardSchema.safeParse(b).data ?? []);
  const spaces = (raw.spaces ?? []).flatMap((s) => spaceSchema.safeParse(s).data ?? []);
  await db.putSpaces(mergeSpaces(await db.spaces(), spaces));
  const have = await db.fileIds();
  for (const b of boards) {
    for (const i of b.items) {
      const data = i.file && !have.has(i.file.id) ? files[`files/${i.file.id}`] : undefined;
      if (i.file && data) await db.putFile({ ...i.file, blob: new Blob([data as BlobPart], { type: i.file.type }) });
    }
    await db.putBoard(b);
  }
  return boards.filter((b) => !b.deletedAt).length;
}
