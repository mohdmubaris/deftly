"use client";
import type { ToolId } from "@/lib/tools";

/**
 * Everything the website keeps lives here, in this browser's IndexedDB — never on Snapdeft's servers.
 * Clearing the browser's site data (cache/cookies/storage) deletes it all.
 */
const DB_NAME = "snapdeft-local";
const DB_VERSION = 1;
const KEEP_KEY = "snapdeft.keepInBrowser";
export const LOCAL_CHANGE_EVENT = "snapdeft:local-change";

export interface LocalFile {
  id: string;
  name: string;
  type: string;
  size: number;
  tool: ToolId;
  createdAt: number;
  blob: Blob;
  meta?: Record<string, unknown>;
}

export interface CodeRecord {
  id: string;
  text: string;
  format: string;
  kind: "scanned" | "created";
  note: string;
  createdAt: number;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("This browser can't store files locally."));
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains("files")) d.createObjectStore("files", { keyPath: "id" }).createIndex("createdAt", "createdAt");
      if (!d.objectStoreNames.contains("codes")) d.createObjectStore("codes", { keyPath: "id" }).createIndex("createdAt", "createdAt");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Couldn't open local storage"));
    };
  });
  return dbPromise;
}

function tx<T>(store: "files" | "codes", mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then(
    (d) =>
      new Promise<T | undefined>((resolve, reject) => {
        const t = d.transaction(store, mode);
        const r = run(t.objectStore(store));
        t.oncomplete = () => resolve(r ? r.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

const changed = () => window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export const keepInBrowser = () => typeof localStorage !== "undefined" && localStorage.getItem(KEEP_KEY) !== "off";
export function setKeepInBrowser(on: boolean) {
  localStorage.setItem(KEEP_KEY, on ? "on" : "off");
  changed();
}

/** Saves a result to this browser if the user allows it. Returns true when saved. */
export async function saveLocalFile(blob: Blob, name: string, tool: ToolId, meta?: Record<string, unknown>): Promise<boolean> {
  if (!keepInBrowser()) return false;
  const rec: LocalFile = { id: newId(), name, type: blob.type || "application/octet-stream", size: blob.size, tool, createdAt: Date.now(), blob, meta };
  try {
    await tx("files", "readwrite", (s) => s.put(rec));
    changed();
    return true;
  } catch (e) {
    console.warn("Couldn't keep file in browser storage", e);
    return false;
  }
}

export async function listLocalFiles(): Promise<LocalFile[]> {
  const all = ((await tx<LocalFile[]>("files", "readonly", (s) => s.getAll())) ?? []) as LocalFile[];
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateLocalFileMeta(id: string, meta: Record<string, unknown>) {
  const rec = (await tx<LocalFile>("files", "readonly", (s) => s.get(id))) as LocalFile | undefined;
  if (!rec) return;
  await tx("files", "readwrite", (s) => s.put({ ...rec, meta: { ...rec.meta, ...meta } }));
  changed();
}

export async function deleteLocalFile(id: string) {
  await tx("files", "readwrite", (s) => s.delete(id));
  changed();
}

export async function listCodes(): Promise<CodeRecord[]> {
  const all = ((await tx<CodeRecord[]>("codes", "readonly", (s) => s.getAll())) ?? []) as CodeRecord[];
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveCode(text: string, format: string, kind: CodeRecord["kind"], note = ""): Promise<CodeRecord | null> {
  if (!keepInBrowser()) return null;
  const now = Date.now();
  const rec: CodeRecord = { id: newId(), text, format, kind, note, createdAt: now, updatedAt: now };
  await tx("codes", "readwrite", (s) => s.put(rec));
  changed();
  return rec;
}

export async function updateCodeNote(id: string, note: string) {
  const rec = (await tx<CodeRecord>("codes", "readonly", (s) => s.get(id))) as CodeRecord | undefined;
  if (!rec) return;
  await tx("codes", "readwrite", (s) => s.put({ ...rec, note, updatedAt: Date.now() }));
  changed();
}

export async function deleteCode(id: string) {
  await tx("codes", "readwrite", (s) => s.delete(id));
  changed();
}

/** Deletes everything Snapdeft kept in this browser. */
export async function clearAllLocalData() {
  await tx("files", "readwrite", (s) => s.clear());
  await tx("codes", "readwrite", (s) => s.clear());
  localStorage.removeItem("snapdeft.myDetails");
  // Boards live in their own database for each person who signed in here.
  const all = (await indexedDB.databases?.()) ?? [];
  await Promise.all(
    all
      .filter((d) => d.name?.startsWith("snapdeft-boards-"))
      .map((d) => new Promise<void>((done) => {
        const r = indexedDB.deleteDatabase(d.name!);
        r.onsuccess = r.onerror = r.onblocked = () => done();
      })),
  );
  changed();
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
}
