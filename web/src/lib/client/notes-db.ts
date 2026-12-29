"use client";
/**
 * Notes & To-do storage: this browser's IndexedDB only — never Snapdeft's servers.
 * Tabs stay in sync through a BroadcastChannel; the same tab gets a window event.
 */
import {
  DEFAULT_LIST_ID,
  DEFAULT_NOTES_SETTINGS,
  defaultList,
  expiredTrash,
  fixOrphans,
  makeBackup,
  mergeRecords,
  notesSettingsSchema,
  type Backup,
  type MergeStrategy,
  type Note,
  type NotesSettings,
  type Todo,
  type TodoList,
} from "@/components/tools/notes/notes-model";

const DB_NAME = "snapdeft-notes";
const DB_VERSION = 1;
const SETTINGS_KEY = "snapdeft.notes.settings";
const CHANNEL = "snapdeft-notes";
export const NOTES_CHANGE_EVENT = "snapdeft:notes-change";

type StoreName = "notes" | "todos" | "lists";
type RecordOf<S extends StoreName> = S extends "notes" ? Note : S extends "todos" ? Todo : TodoList;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("This browser can't keep notes on this device."));
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains("notes")) d.createObjectStore("notes", { keyPath: "id" });
      if (!d.objectStoreNames.contains("todos")) d.createObjectStore("todos", { keyPath: "id" }).createIndex("listId", "listId");
      if (!d.objectStoreNames.contains("lists")) d.createObjectStore("lists", { keyPath: "id" });
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => {
        d.close();
        dbPromise = null;
      };
      resolve(d);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Couldn't open notes storage"));
    };
  });
  return dbPromise;
}

function run<T>(stores: StoreName[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (d) =>
      new Promise<T | undefined>((resolve, reject) => {
        const t = d.transaction(stores, mode);
        const r = fn(t);
        t.oncomplete = () => resolve(r ? r.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error ?? new Error("Storage is full or blocked."));
      }),
  );
}

const getAll = <S extends StoreName>(s: S) => run<RecordOf<S>[]>([s], "readonly", (t) => t.objectStore(s).getAll() as IDBRequest<RecordOf<S>[]>).then((r) => r ?? []);

// ───────────── Change notifications (same tab + other tabs) ─────────────

const TAB_ID = Math.random().toString(36).slice(2);
let channel: BroadcastChannel | null = null;
function bc(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  channel ??= new BroadcastChannel(CHANNEL);
  return channel;
}

function changed() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NOTES_CHANGE_EVENT));
  try {
    bc()?.postMessage({ type: "changed", tab: TAB_ID, at: Date.now() });
  } catch {
    /* channel closed */
  }
}

/** Subscribe to changes from this tab and other tabs. Returns an unsubscribe function. */
export function onNotesChange(cb: () => void): () => void {
  window.addEventListener(NOTES_CHANGE_EVENT, cb);
  const c = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;
  // Messages from this tab are already covered by the window event.
  if (c) c.onmessage = (e: MessageEvent<{ tab?: string }>) => e.data?.tab !== TAB_ID && cb();
  const onStorage = (e: StorageEvent) => e.key === SETTINGS_KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(NOTES_CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
    c?.close();
  };
}

// ───────────── Repo ─────────────

export const newNotesId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export interface NotesData {
  notes: Note[];
  todos: Todo[];
  lists: TodoList[];
}

/** Loads everything, creating the default list and purging trash older than 30 days. */
export async function loadAll(now = Date.now()): Promise<NotesData> {
  const [notes, todos, lists] = await Promise.all([getAll("notes"), getAll("todos"), getAll("lists")]);
  const expired = expiredTrash(notes, now);
  if (expired.length) await run(["notes"], "readwrite", (t) => void expired.forEach((n) => t.objectStore("notes").delete(n.id)));
  let allLists = lists;
  if (!lists.some((l) => l.id === DEFAULT_LIST_ID)) {
    const inbox = defaultList(now);
    await run(["lists"], "readwrite", (t) => void t.objectStore("lists").put(inbox));
    allLists = [inbox, ...lists];
  }
  const ids = new Set(expired.map((n) => n.id));
  return { notes: notes.filter((n) => !ids.has(n.id)), todos, lists: allLists.sort((a, b) => a.order - b.order) };
}

export async function putNote(n: Note) {
  await run(["notes"], "readwrite", (t) => void t.objectStore("notes").put(n));
  changed();
}
export async function deleteNote(id: string) {
  await run(["notes"], "readwrite", (t) => void t.objectStore("notes").delete(id));
  changed();
}
export async function emptyTrash(ids: string[]) {
  await run(["notes"], "readwrite", (t) => void ids.forEach((id) => t.objectStore("notes").delete(id)));
  changed();
}

export async function putTodos(items: Todo[]) {
  if (!items.length) return;
  await run(["todos"], "readwrite", (t) => void items.forEach((i) => t.objectStore("todos").put(i)));
  changed();
}
export const putTodo = (t: Todo) => putTodos([t]);
export async function deleteTodo(id: string) {
  await run(["todos"], "readwrite", (t) => void t.objectStore("todos").delete(id));
  changed();
}
export async function clearDone(ids: string[]) {
  await run(["todos"], "readwrite", (t) => void ids.forEach((id) => t.objectStore("todos").delete(id)));
  changed();
}

export async function putList(l: TodoList) {
  await run(["lists"], "readwrite", (t) => void t.objectStore("lists").put(l));
  changed();
}
/** Deletes a list; its to-dos move to the default list. */
export async function deleteList(id: string, todos: Todo[]) {
  if (id === DEFAULT_LIST_ID) return;
  const now = Date.now();
  await run(["lists", "todos"], "readwrite", (t) => {
    t.objectStore("lists").delete(id);
    for (const td of todos) if (td.listId === id) t.objectStore("todos").put({ ...td, listId: DEFAULT_LIST_ID, updatedAt: now });
  });
  changed();
}

// ───────────── Settings (small, so localStorage — read synchronously by the reminder engine) ─────────────

export function getNotesSettings(): NotesSettings {
  if (typeof localStorage === "undefined") return DEFAULT_NOTES_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_NOTES_SETTINGS;
    const r = notesSettingsSchema.safeParse({ ...DEFAULT_NOTES_SETTINGS, ...JSON.parse(raw) });
    return r.success ? r.data : DEFAULT_NOTES_SETTINGS;
  } catch {
    return DEFAULT_NOTES_SETTINGS;
  }
}
export function saveNotesSettings(s: NotesSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  changed();
}

/** True if anything needs the reminder engine (lets other pages skip opening the database). */
export function remindersWanted(): boolean {
  if (typeof localStorage === "undefined") return false;
  return localStorage.getItem("snapdeft.notes.hasReminders") === "1" || getNotesSettings().daily.enabled;
}
export function setRemindersWanted(on: boolean) {
  localStorage.setItem("snapdeft.notes.hasReminders", on ? "1" : "0");
}

// ───────────── Backup / restore ─────────────

export async function exportBackup(): Promise<Backup> {
  const data = await loadAll();
  return makeBackup({ ...data, settings: getNotesSettings() });
}

export async function importBackup(b: Backup, strategy: MergeStrategy, opts: { settings?: boolean } = {}) {
  const cur = await loadAll();
  const notes = mergeRecords(cur.notes, b.notes, strategy);
  const lists = mergeRecords(cur.lists, b.lists, strategy);
  if (!lists.result.some((l) => l.id === DEFAULT_LIST_ID)) lists.result.unshift(defaultList(Date.now()));
  const todos = mergeRecords(cur.todos, b.todos, strategy);
  const fixed = fixOrphans(todos.result, lists.result);
  await run(["notes", "todos", "lists"], "readwrite", (t) => {
    if (strategy === "replace") {
      t.objectStore("notes").clear();
      t.objectStore("todos").clear();
      t.objectStore("lists").clear();
    }
    notes.result.forEach((n) => t.objectStore("notes").put(n));
    lists.result.forEach((l) => t.objectStore("lists").put(l));
    fixed.forEach((td) => t.objectStore("todos").put(td));
  });
  if (opts.settings && b.settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(b.settings));
  changed();
  return { notes: notes.added + notes.updated, todos: todos.added + todos.updated, lists: lists.added + lists.updated };
}
