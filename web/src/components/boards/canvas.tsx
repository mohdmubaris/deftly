"use client";
import { Bold, ChevronLeft, Download, Ellipsis, ExternalLink, Eye, FileText, Folder, FolderOpen, Frame, ImageDown, ImagePlus, Link2, ListTodo, Maximize, Minimize, Moon, ScanSearch, Sun, Minus, Plus, Redo2, Sheet as SheetIcon, Sparkles, StickyNote, Table2, Trash2, Type, Undo2, ALargeSmall, MessageSquareText, Shapes, SlidersHorizontal, UserPlus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/tools/notes/sheet";
import { Button } from "@/components/ui/button";
import { noHistory, record, travel } from "@/lib/boards/history";
import { ATTACH_ROW, boardVersion, bounds, cloneItems, COLORS, filesOf, insideGroup, itemsIn, look, mergeBoards, moveInto, newItem, newLine, sheetsOf, snap, textHeight, todoHeight, toUrl, withContent, withFolders, type Board, type Content, type FileRef, type Item, type Kind, type Line, type Style } from "@/lib/boards/model";
import { buildXlsx } from "@/lib/boards/xlsx";
import { readBoardFile, type BoardsDb } from "@/lib/client/boards-db";
import type { DriveSync } from "@/lib/client/boards-drive";
import { haptic } from "@/lib/client/haptics";
import { listLocalFiles, type LocalFile } from "@/lib/client/local-store";
import { useBoardOptions } from "@/lib/client/config";
import { Room, type Me, type Person, type Tree } from "@/lib/client/live";
import { cn } from "@/lib/utils/cn";
import { formatBytes } from "@/lib/utils/format";
import { cardTitle } from "@/lib/boards/reminders";
import { RemindPanel, whenShort } from "./reminders";
import { AiPanel } from "./ai-panel";
import { Card } from "./card";
import { arrow, boardPicture } from "./draw";
import { openFile, saveBlob } from "./files";
import { Face, SharePanel } from "./share";
import { Memos, MorePanel, SideTools } from "./side-tools";
import { BoardSwitcher, useFullScreen, useLightDark, type BoardLink } from "./view-tools";
import { StylePanel, Swatches } from "./style-panel";

type View = { x: number; y: number; k: number };
type Pt = { x: number; y: number };
type Drag = { ids: Set<string>; dx: number; dy: number };
type Gesture =
  | { t: "pan"; from: Pt; view: View; moved: boolean; item: string | null; time: number; shift: boolean }
  | { t: "move"; from: Pt; ids: Set<string>; item: string; moved: boolean; shift: boolean; last: Pt; time: number; grip?: boolean }
  | { t: "size"; from: Pt; item: Item; last: Pt }
  | { t: "link"; item: Item; last: Pt }
  | { t: "box"; from: Pt; last: Pt }
  | { t: "pinch"; view: View; mid: Pt; dist: number };

const clampK = (k: number) => Math.min(3, Math.max(0.15, k));
const ADD: { kind: Kind; label: string; icon: typeof Plus; main?: boolean }[] = [
  { kind: "note", label: "Note", icon: StickyNote, main: true },
  { kind: "text", label: "Text", icon: Type },
  { kind: "todo", label: "To-do", icon: ListTodo, main: true },
  { kind: "image", label: "Photo", icon: ImagePlus, main: true },
  { kind: "file", label: "File", icon: FileText },
  { kind: "link", label: "Link", icon: Link2 },
  { kind: "table", label: "Table", icon: Table2 },
  { kind: "shape", label: "Shape", icon: Shapes },
  { kind: "folder", label: "Folder", icon: Folder },
  { kind: "group", label: "Section", icon: Frame },
];

export interface CanvasProps {
  initial: Board;
  db: BoardsDb;
  drive: DriveSync | null;
  driveAvailable: boolean;
  onConnectDrive: () => void;
  me: Me;
  tree: () => Promise<Tree>;
  status: ReactNode;
  boards: BoardLink[];
  onSwitch: (id: string) => void;
  onNew: () => void;
  onBack: () => void;
  onSaved: () => void;
}

export function Canvas({ initial, db, drive, driveAvailable, onConnectDrive, me, tree, status, boards, onSwitch, onNew, onBack, onSaved }: CanvasProps) {
  const full = useFullScreen();
  const lightDark = useLightDark();
  const options = useBoardOptions();
  const { maxFileMb, maxFilesPerCard } = options;
  /** Someone else's board that this person may only look at. */
  const ro = initial.role === "view";
  const [board, setBoard] = useState(initial);
  const cur = useRef(initial);
  const [view, setViewState] = useState<View>({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  const [sel, setSel] = useState<ReadonlySet<string>>(new Set());
  const [selLine, setSelLine] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [folder, setFolderState] = useState<string | undefined>(undefined);
  const folderRef = useRef<string | undefined>(undefined);
  /** Folder under the card being dragged. */
  const [into, setInto] = useState<string | null>(null);
  const intoRef = useRef<string | null>(null);
  const [styling, setStyling] = useState(false);
  const [memos, setMemos] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [offline, setOffline] = useState(false);
  const [screen, setScreen] = useState({ w: 1024, h: 768 });
  const room = useRef<Room | null>(null);
  const mouse = useRef<Pt>({ x: 0, y: 0 });
  const [sizing, setSizing] = useState<Item | null>(null);
  const [wire, setWire] = useState<{ from: Item; to: Pt; over: string | null } | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [ghost, setGhost] = useState<{ kind: Kind; at: Pt } | null>(null);
  const [panel, setPanel] = useState<"more" | "menu" | "link" | "mine" | "ai" | "item" | "share" | null>(null);
  const [remind, setRemind] = useState<{ id: string; task?: string } | null>(null);
  const openRemind = useCallback((id: string, task?: string) => setRemind({ id, task }), []);
  const [hues, setHues] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [hist, setHist] = useState(noHistory);
  const root = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Pt>());
  const lastTap = useRef({ time: 0, x: 0, y: 0 });
  const picker = useRef<HTMLInputElement>(null);
  const pickAt = useRef<Pt | null>(null);
  /** The card that picked files go onto, instead of the board. */
  const pickFor = useRef<string | null>(null);
  const hereNow = useCallback(() => itemsIn(cur.current.items, folderRef.current), []);
  const raf = useRef(0);
  const edgeRef = useRef<() => void>(() => {});

  const setView = useCallback((v: View) => {
    viewRef.current = v;
    setViewState(v);
  }, []);
  const local = useCallback((e: { clientX: number; clientY: number }): Pt => {
    const r = root.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }, []);
  const world = useCallback((p: Pt): Pt => ({ x: (p.x - viewRef.current.x) / viewRef.current.k, y: (p.y - viewRef.current.y) / viewRef.current.k }), []);

  // ───────── Saving ─────────
  const timer = useRef(0);
  const dirty = useRef(false);
  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    try {
      await db.putBoard(cur.current);
      onSaved();
    } catch (e) {
      dirty.current = true;
      toast.error(e instanceof Error ? e.message : "Couldn't save this board.");
    }
  }, [db, onSaved]);
  const put = useCallback(
    (b: Board) => {
      cur.current = b;
      setBoard(b);
      dirty.current = true;
      room.current?.push(b);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void save(), 350);
    },
    [save],
  );
  useEffect(() => {
    const flush = () => void save();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    const off = db.onChange(() =>
      void db.board(cur.current.id).then((b) => {
        if (!b) return;
        const m = mergeBoards(cur.current, b);
        if (boardVersion(m) === boardVersion(cur.current)) return;
        cur.current = m;
        setBoard(m);
        room.current?.push(m);
      }),
    );
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      off();
      flush();
    };
  }, [db, save]);

  // ───────── Together ─────────
  const shared = options.sharing && !!(board.live || board.from);
  const beat = useCallback((d?: Drag | null) => {
    room.current?.presence({ ...mouse.current, f: folderRef.current, s: [...selRef.current], ...(d ? { d: { i: [...d.ids], x: d.dx, y: d.dy } } : {}) });
  }, []);
  const selRef = useRef(sel);
  useEffect(() => {
    selRef.current = sel;
    beat();
  }, [sel, folder, beat]);
  const left = useRef(onBack);
  useEffect(() => void (left.current = onBack), [onBack]);
  useEffect(() => {
    if (!shared) return;
    let off = false;
    let r: Room | null = null;
    void tree()
      .then((t) => {
        if (off) return;
        r = new Room(t, cur.current.id, me, !ro, {
          board: (merge) => {
            const m = merge(cur.current);
            if (boardVersion(m) !== boardVersion(cur.current)) {
              cur.current = m;
              setBoard(m);
              dirty.current = true;
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => void save(), 350);
            }
            r?.push(cur.current);
          },
          people: setPeople,
          ended: () => {
            if (off || !cur.current.from) return;
            dirty.current = false;
            window.clearTimeout(timer.current);
            void db.putBoard({ ...cur.current, deletedAt: Date.now(), u: Date.now() }).finally(() => left.current());
            toast("This board isn't shared with you any more");
          },
          trouble: setOffline,
        });
        room.current = r;
        return r.start(cur.current).then(() => setOffline(false));
      })
      .catch(() => !off && setOffline(true));
    return () => {
      off = true;
      r?.close();
      room.current = null;
      setPeople([]);
    };
  }, [shared, ro, tree, me, db, save]);

  // On a shared board, files this person added get a link in their Drive, so the others can open them.
  const publishing = useRef(false);
  const notMine = useRef(new Set<string>());
  useEffect(() => {
    if (!shared || ro || !drive || publishing.current) return;
    const need = board.items.flatMap(filesOf).filter((f) => !f.d && !notMine.current.has(f.id));
    if (!need.length) return;
    publishing.current = true;
    void (async () => {
      const got = new Map<string, string>();
      try {
        await save();
        await drive.sync();
        for (const f of need) {
          const d = await drive.publish(f.id);
          if (d) got.set(f.id, d);
          else notMine.current.add(f.id);
        }
      } catch {
        need.forEach((f) => got.has(f.id) || notMine.current.add(f.id));
      }
      publishing.current = false;
      if (got.size) put(withContent(cur.current, { items: cur.current.items.map((i) => setLinks(i, (f) => (got.has(f.id) ? { ...f, d: got.get(f.id) } : f))), lines: cur.current.lines }));
    })();
  }, [shared, ro, drive, board.items, put, save]);
  const setLive = async (on: boolean) => {
    if (on) return put({ ...cur.current, live: true, u: Math.max(Date.now(), cur.current.u + 1) });
    const open = cur.current.items.flatMap(filesOf).filter((f) => f.d);
    const next = open.length ? withContent(cur.current, { items: cur.current.items.map((i) => setLinks(i, ({ d: _, ...f }) => f)), lines: cur.current.lines }) : cur.current;
    put({ ...next, live: false, u: Math.max(Date.now(), next.u + 1) });
    toast("Sharing stopped");
    if (!open.length) return;
    const done = drive ? await Promise.allSettled(open.map((f) => drive.unpublish(f.id))) : [];
    if (!drive || done.some((d) => d.status === "rejected")) toast("Files are still open to anyone who has their link", { description: "Remove them, or change their sharing, in the Snapdeft Boards folder of your Google Drive." });
  };

  // ───────── Changing things ─────────
  /** Every change goes through here: it is saved, sent to the others, and can be undone. */
  const change = useCallback(
    (next: Board, key = "") => {
      if (ro) return;
      const was = cur.current;
      setHist((h) => record(h, was, next, key));
      put(next);
    },
    [put, ro],
  );
  const commit = useCallback((c: Partial<Content>, key = "") => change(withContent(cur.current, { items: c.items ?? cur.current.items, lines: c.lines ?? cur.current.lines }), key), [change]);
  /** Typing makes one undo step per pause, not one per letter. */
  const patch = useCallback((id: string, p: Partial<Item>) => commit({ items: cur.current.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }, `${id}:${Object.keys(p)[0]}`), [commit]);
  const step = useCallback(
    (dir: "back" | "next") => {
      const t = travel(cur.current, hist, dir);
      if (!t || ro) return;
      setHist(t.history);
      setEditing(null);
      setSelLine(null);
      const there = new Set(t.board.items.map((i) => i.id));
      setSel((x) => new Set([...x].filter((k) => there.has(k))));
      put(t.board);
    },
    [hist, put, ro],
  );
  const topZ = () => Math.max(0, ...cur.current.items.map((i) => i.z)) + 1;
  const pick = (id: string) => {
    setHues(false);
    setMemos(null);
    setSelLine(null);
    setSel(new Set([id]));
  };
  const middle = useCallback((): Pt => {
    const r = root.current!.getBoundingClientRect();
    return world({ x: r.width / 2, y: r.height / 2 - 20 });
  }, [world]);

  const addItems = useCallback(
    (raw: Item[], where = folderRef.current) => {
      if (!raw.length || ro) return;
      const list = raw.map((i) => ({ ...i, in: where }));
      commit({ items: [...cur.current.items, ...list] });
      if (where !== folderRef.current) return;
      setSelLine(null);
      setSel(new Set(list.map((i) => i.id)));
      haptic("tick");
    },
    [commit, ro],
  );
  /** Moves the view so the cards can be seen. */
  const show = useCallback(
    (list: Pick<Item, "x" | "y" | "w" | "h">[], minK = 0) => {
      const b = bounds(list);
      const r = root.current?.getBoundingClientRect();
      if (!b || !r) return;
      const [top, bottom, side] = [84, 112, 20];
      const k = clampK(Math.min(1, (r.width - side * 2) / b.w, (r.height - top - bottom) / b.h));
      if (k < minK) return setView({ k: minK, x: side - b.x * minK, y: top - b.y * minK });
      setView({ k, x: (r.width - b.w * k) / 2 - b.x * k, y: top + (r.height - top - bottom - b.h * k) / 2 - b.y * k });
    },
    [setView],
  );
  useEffect(() => {
    // Large boards open at a size people can read, from the top left corner.
    if (hereNow().length) show(hereNow(), 0.8);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the board opens
  }, []);

  const enter = useCallback(
    (id: string | undefined) => {
      folderRef.current = id;
      setFolderState(id);
      setSel(new Set());
      setSelLine(null);
      setEditing(null);
      setMemos(null);
      setStyling(false);
      const list = hereNow();
      const r = root.current!.getBoundingClientRect();
      if (list.length) show(list, 0.8);
      else setView({ x: r.width / 2, y: r.height / 2, k: 1 });
    },
    [hereNow, setView, show],
  );
  const folderItem = folder ? board.items.find((i) => i.id === folder) : undefined;
  useEffect(() => {
    // The folder was deleted, here or by someone else
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leaves a place that no longer exists
    if (folder && !folderItem) enter(undefined);
  }, [folder, folderItem, enter]);
  useEffect(() => {
    const el = root.current!;
    const o = new ResizeObserver(() => setScreen({ w: el.clientWidth, h: el.clientHeight }));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  /** Puts files on a card, under its content. */
  const attach = useCallback(
    async (id: string, files: Iterable<File>) => {
      const refs: FileRef[] = [];
      for (const f of files) {
        try {
          const { file } = await readBoardFile(f, maxFileMb);
          await db.putFile(file);
          refs.push({ id: file.id, name: file.name.slice(0, 300), type: file.type.slice(0, 200), size: file.size });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : `Couldn't add ${f.name}.`);
        }
      }
      const it = cur.current.items.find((i) => i.id === id);
      if (!it || !refs.length) return;
      const room = Math.max(0, maxFilesPerCard - (it.files?.length ?? 0));
      if (refs.length > room) toast(`A card can hold ${maxFilesPerCard} file${maxFilesPerCard === 1 ? "" : "s"}`);
      const add = refs.slice(0, room);
      commit({ items: cur.current.items.map((i) => (i.id === id ? { ...i, files: [...(i.files ?? []), ...add], h: i.h + add.length * ATTACH_ROW } : i)) });
      haptic("success");
      void navigator.storage?.persist?.().catch(() => false);
    },
    [commit, db, maxFileMb, maxFilesPerCard],
  );
  const addFiles = useCallback(
    async (files: Iterable<File>, at?: Pt | null, where?: string) => {
      const p = at ?? middle();
      const made: Item[] = [];
      let n = 0;
      for (const f of files) {
        try {
          const { file, image } = await readBoardFile(f, maxFileMb);
          await db.putFile(file);
          const ref = { id: file.id, name: file.name, type: file.type, size: file.size };
          const [ox, oy] = [(n % 3) * 304, Math.floor(n / 3) * 240];
          const w = 280;
          made.push(image ? newItem("image", p.x + ox, p.y + oy, topZ() + n, { file: ref, w, h: Math.min(480, Math.max(80, Math.round((w * image.h) / image.w))) }) : newItem("file", p.x + ox, p.y + oy, topZ() + n, { file: ref }));
          n++;
        } catch (e) {
          toast.error(e instanceof Error ? e.message : `Couldn't add ${f.name}.`);
        }
      }
      addItems(made, where ?? folderRef.current);
      void navigator.storage?.persist?.().catch(() => false);
    },
    [addItems, db, maxFileMb, middle],
  );
  const addLink = useCallback(
    (raw: string, at?: Pt) => {
      const url = toUrl(raw);
      if (!url) return false;
      const p = at ?? middle();
      const u = new URL(url);
      const name = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "").replace(/[-_]+/g, " ").replace(/\.\w+$/, "").slice(0, 80);
      addItems([newItem("link", p.x, p.y, topZ(), { url, text: name.length > 3 ? name[0].toUpperCase() + name.slice(1) : u.hostname.replace(/^www\./, "") })]);
      return true;
    },
    [addItems, middle],
  );
  const add = useCallback(
    (kind: Kind, at?: Pt) => {
      setPanel(null);
      if (ro) return;
      if (kind === "image" || kind === "file") {
        pickAt.current = at ?? null;
        pickFor.current = null;
        picker.current!.accept = kind === "image" ? "image/*" : "";
        picker.current!.click();
        return;
      }
      if (kind === "link") {
        pickAt.current = at ?? null;
        setPanel("link");
        return;
      }
      const p = at ?? middle();
      const taken = !at && hereNow().some((i) => Math.abs(i.x + i.w / 2 - p.x) < 24 && Math.abs(i.y + i.h / 2 - p.y) < 24);
      const it = newItem(kind, p.x + (taken ? 40 : 0), p.y + (taken ? 40 : 0), topZ());
      addItems([it]);
      if (kind === "note" || kind === "text" || kind === "group" || kind === "folder") setEditing(it.id);
      if (kind === "shape") setStyling(true);
    },
    [addItems, hereNow, middle, ro],
  );

  const chosen = useMemo(() => board.items.filter((i) => sel.has(i.id)), [board.items, sel]);
  const one = chosen.length === 1 ? chosen[0] : null;
  const remove = useCallback(() => {
    const { items, lines } = cur.current;
    if (selLine) commit({ lines: lines.filter((l) => l.id !== selLine) });
    else if (sel.size) {
      const all = withFolders(items, sel);
      commit({ items: items.filter((i) => !all.has(i.id)), lines: lines.filter((l) => !all.has(l.a) && !all.has(l.b)) });
    }
    setSel(new Set());
    setSelLine(null);
    setEditing(null);
  }, [commit, sel, selLine]);
  const duplicate = useCallback(() => {
    const { items, lines } = cur.current;
    const copy = cloneItems(cur.current, withInside(hereNow(), sel), 32, 32, topZ());
    if (!copy.items.length) return;
    commit({ items: [...items, ...copy.items], lines: [...lines, ...copy.lines] });
    setSel(new Set(copy.items.filter((i) => i.in === folderRef.current).map((i) => i.id)));
    haptic("tick");
  }, [commit, hereNow, sel]);
  const edit = (p: Partial<Item>, key = "") => commit({ items: cur.current.items.map((i) => (sel.has(i.id) ? { ...i, ...p } : i)) }, key);
  const restyle = (p: Partial<Style>, remove: (keyof Style)[] = []) =>
    commit(
      {
        items: cur.current.items.map((i) => {
          if (!sel.has(i.id)) return i;
          const st = { ...i.st, ...p };
          for (const k of remove) delete st[k];
          const n: Item = { ...i, st };
          // Bigger text makes the card taller, so nothing is cut off.
          if (p.px || p.wt || p.font) {
            const extra = (i.files?.length ?? 0) * ATTACH_ROW;
            if (i.kind === "note" || i.kind === "text") n.h = Math.max(i.h, textHeight(i.text ?? "", i.w, look(n).px) + extra);
            if (i.kind === "todo") n.h = Math.max(i.h, todoHeight(i.checks?.length ?? 0, look(n).px) + extra);
          }
          return n;
        }),
      },
      `st:${[...Object.keys(p), ...remove].join()}`,
    );
  const recolor = (color: Item["color"]) =>
    commit({
      items: cur.current.items.map((i) => {
        if (!sel.has(i.id)) return i;
        const { fill: _, ...st } = i.st ?? {};
        return { ...i, color, st };
      }),
    });
  const restyleLine = (p: Partial<Line>) => commit({ lines: cur.current.lines.map((l) => (l.id === selLine ? { ...l, ...p } : l)) }, `line:${selLine}`);
  const move2 = (to: string | null) => {
    setPanel(null);
    const items = moveInto(cur.current.items, withInside(hereNow(), sel), to ?? folderItem?.in);
    commit({ items });
    setSel(new Set());
    toast(to ? `Moved to “${items.find((i) => i.id === to)?.text || "New folder"}”` : "Moved out of the folder");
  };
  const newFolder = () => {
    setPanel(null);
    const ids = withInside(hereNow(), sel);
    const b = bounds(hereNow().filter((i) => ids.has(i.id)));
    if (!b) return;
    const f = newItem("folder", b.x + b.w / 2, b.y + b.h / 2, topZ(), { in: folderRef.current });
    commit({ items: [...cur.current.items.map((i) => (ids.has(i.id) ? { ...i, in: f.id } : i)), f] });
    pick(f.id);
    setEditing(f.id);
  };
  const order = (to: "front" | "back") => {
    setPanel(null);
    const z = to === "front" ? topZ() : Math.min(0, ...cur.current.items.map((i) => i.z)) - 1;
    commit({ items: cur.current.items.map((i) => (sel.has(i.id) ? { ...i, z } : i)) });
  };
  const openRef = useCallback(
    async (f: FileRef) => {
      if (!(await openFile(db, drive, f).catch(() => false))) toast("This file isn't here yet", { description: cur.current.live || cur.current.from ? "It opens once the person who added it connects Google Drive." : "Connect Google Drive on both devices to open it here." });
    },
    [db, drive],
  );
  const open = async (i: Item) => {
    if (i.url && toUrl(i.url)) window.open(i.url, "_blank", "noopener,noreferrer");
    else if (i.file) await openRef(i.file);
  };
  const excel = (items: Item[]) => {
    const sheets = sheetsOf(items);
    if (!sheets.length) return void toast("Nothing for a spreadsheet yet", { description: "Add a to-do list or a table first, or let AI turn your notes into one." });
    saveBlob(new Blob([buildXlsx(sheets) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${fileName(items.length === 1 ? items[0].text || board.name : board.name)}.xlsx`);
  };

  // ───────── Touch, mouse and pen ─────────
  const zoomAt = useCallback(
    (p: Pt, k: number) => {
      const v = viewRef.current;
      const nk = clampK(k);
      setView({ k: nk, x: p.x - ((p.x - v.x) / v.k) * nk, y: p.y - ((p.y - v.y) / v.k) * nk });
    },
    [setView],
  );
  useEffect(() => {
    const el = root.current!;
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest("[data-chrome]")) return;
      e.preventDefault();
      const v = viewRef.current;
      if (e.ctrlKey || e.metaKey) zoomAt(local(e), v.k * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.004)));
      else setView({ ...v, x: v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [local, setView, zoomAt]);

  const applyMove = useCallback(() => {
    const g = gesture.current;
    if (!g) return;
    if (g.t === "move" && g.moved) {
      const p = world(g.last);
      const d = { ids: g.ids, dx: snap(p.x - g.from.x), dy: snap(p.y - g.from.y) };
      setDrag(d);
      beat(d);
      const f = hereNow().find((i) => i.kind === "folder" && !g.ids.has(i.id) && p.x > i.x && p.x < i.x + i.w && p.y > i.y && p.y < i.y + i.h);
      intoRef.current = f?.id ?? null;
      setInto(intoRef.current);
    } else if (g.t === "size") {
      const p = world(g.last);
      const min = { text: 80, group: 160, shape: 24 }[g.item.kind as "text"] ?? 120;
      const w = Math.max(min, snap(g.item.w + p.x - g.from.x));
      const h = g.item.kind === "image" ? Math.round((w * g.item.h) / g.item.w) : Math.max({ text: 40, shape: 24 }[g.item.kind as "text"] ?? 72, snap(g.item.h + p.y - g.from.y));
      setSizing({ ...g.item, w, h });
    }
  }, [beat, hereNow, world]);
  /** Holding a card at the edge of the screen scrolls the board, so it can go anywhere, also on a phone. */
  const edge = useCallback(() => {
    const g = gesture.current;
    if (!g || !(g.t === "move" && g.moved)) return;
    const r = root.current!.getBoundingClientRect();
    const push = (p: number, size: number, a: number, b: number) => (p < a ? Math.min(9, (a - p) / 5) : p > size - b ? -Math.min(9, (p - size + b) / 5) : 0);
    const [vx, vy] = [push(g.last.x, r.width, 32, 32), push(g.last.y, r.height, 72, 40)];
    if (vx || vy) {
      const v = viewRef.current;
      setView({ ...v, x: v.x + vx, y: v.y + vy });
      applyMove();
    }
    raf.current = requestAnimationFrame(() => edgeRef.current());
  }, [applyMove, setView]);
  useEffect(() => {
    edgeRef.current = edge;
    return () => cancelAnimationFrame(raf.current);
  }, [edge]);

  const clear = () => {
    cancelAnimationFrame(raf.current);
    gesture.current = null;
    setDrag(null);
    setSizing(null);
    setWire(null);
    setMarquee(null);
    setInto(null);
    intoRef.current = null;
    beat();
  };
  const down = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement;
    // Leaving a text box by tapping anywhere else finishes and saves it.
    const at = document.activeElement as HTMLElement | null;
    if (at && at !== t && root.current!.contains(at) && at.matches("input, textarea") && !t.closest("[data-chrome]")) at.blur();
    const grip = !!t.closest("[data-grip]") && sel.size > 0;
    if (grip) e.preventDefault();
    if ((!grip && t.closest("[data-chrome]")) || (e.pointerType === "mouse" && e.button === 2)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      clear();
      gesture.current = { t: "pinch", view: viewRef.current, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
      return;
    }
    if (pointers.current.size > 2) return;
    if (grip) {
      const ids = new Set([...withInside(hereNow(), sel)].filter((id) => !cur.current.items.find((i) => i.id === id)?.lock));
      gesture.current = { t: "move", from: world(p), ids, item: [...sel][0], moved: false, shift: false, last: p, time: e.timeStamp, grip: true };
      root.current!.setPointerCapture(e.pointerId);
      return;
    }
    const chosenBy = t.closest("[data-pick]")?.closest<HTMLElement>("[data-item]")?.dataset.item;
    if (chosenBy && !ro) return pick(chosenBy);
    if (t.closest("[data-stop]")) return;
    const el = t.closest<HTMLElement>("[data-item]");
    const item = el && cur.current.items.find((i) => i.id === el.dataset.item);
    const handle = t.closest<HTMLElement>("[data-handle]")?.dataset.handle;
    if (handle && one) {
      root.current!.setPointerCapture(e.pointerId);
      gesture.current = handle === "size" ? { t: "size", from: world(p), item: one, last: p } : { t: "link", item: one, last: p };
      return;
    }
    const line = t.closest<SVGElement>("[data-line]")?.dataset.line;
    if (line && !ro) {
      setMemos(null);
      setSel(new Set());
      setSelLine(line);
      return;
    }
    const mid = e.pointerType === "mouse" && e.button === 1;
    // A group is moved by its name, or anywhere once it is selected; otherwise its open space scrolls the board.
    const grab = item && !mid && !ro && !item.lock && (item.kind !== "group" || sel.has(item.id) || t.closest("[data-grouphead]") || e.pointerType === "mouse");
    if (grab) {
      const ids = new Set([...withInside(hereNow(), sel.has(item.id) ? sel : new Set([item.id]))].filter((id) => !cur.current.items.find((i) => i.id === id)?.lock));
      gesture.current = { t: "move", from: world(p), ids, item: item.id, moved: false, shift: e.shiftKey, last: p, time: e.timeStamp };
    } else if (e.shiftKey && e.pointerType === "mouse" && !item && !ro) gesture.current = { t: "box", from: p, last: p };
    else gesture.current = { t: "pan", from: p, view: viewRef.current, moved: false, item: item?.id ?? null, time: e.timeStamp, shift: e.shiftKey };
  };
  const move = (e: React.PointerEvent) => {
    const p = local(e);
    mouse.current = world(p);
    if (room.current && gesture.current?.t !== "move") beat();
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g) return;
    if (g.t === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!b) return;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const k = clampK((g.view.k * Math.hypot(a.x - b.x, a.y - b.y)) / g.dist);
      setView({ k, x: mid.x - ((g.mid.x - g.view.x) / g.view.k) * k, y: mid.y - ((g.mid.y - g.view.y) / g.view.k) * k });
      return;
    }
    if (g.t === "pan") {
      const [dx, dy] = [p.x - g.from.x, p.y - g.from.y];
      if (!g.moved && Math.hypot(dx, dy) < 5) return;
      if (!g.moved) root.current!.setPointerCapture(e.pointerId);
      g.moved = true;
      setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy });
    } else if (g.t === "move") {
      if (!g.moved) {
        const s = world(p);
        if (Math.hypot(s.x - g.from.x, s.y - g.from.y) * viewRef.current.k < 5) return;
        root.current!.setPointerCapture(e.pointerId);
        g.moved = true;
        haptic("tick");
        (document.activeElement as HTMLElement | null)?.blur?.();
        setEditing(null);
        raf.current = requestAnimationFrame(edge);
      }
      g.last = p;
      applyMove();
    } else if (g.t === "size") {
      g.last = p;
      applyMove();
    } else if (g.t === "link") {
      g.last = p;
      setWire({ from: g.item, to: world(p), over: under(e, g.item.id) });
    } else {
      g.last = p;
      setMarquee({ x: Math.min(p.x, g.from.x), y: Math.min(p.y, g.from.y), w: Math.abs(p.x - g.from.x), h: Math.abs(p.y - g.from.y) });
    }
  };
  const under = (e: { clientX: number; clientY: number }, not: string) => {
    const hits = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>("[data-item]")?.dataset.item);
    return hits.find((h) => h && h !== not) ?? null;
  };
  const up = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (!g) return;
    if (e.type === "pointercancel") return clear();
    const p = local(e);
    if (g.t === "pinch") {
      const [rest] = pointers.current.values();
      gesture.current = rest ? { t: "pan", from: rest, view: viewRef.current, moved: true, item: null, time: 0, shift: false } : null;
      return;
    }
    if (g.t === "move" && g.moved) {
      const w = world(p);
      const [dx, dy] = [snap(w.x - g.from.x), snap(w.y - g.from.y)];
      const f = intoRef.current;
      if (f) {
        commit({ items: moveInto(cur.current.items, g.ids, f) });
        haptic("success");
        toast(`Moved to “${cur.current.items.find((i) => i.id === f)?.text || "New folder"}”`, { duration: 2000 });
        setSel(new Set());
        return clear();
      }
      if (dx || dy) {
        const z = topZ();
        commit({ items: cur.current.items.map((i) => (g.ids.has(i.id) ? { ...i, x: i.x + dx, y: i.y + dy, z: i.id === g.item && i.kind !== "group" ? z : i.z } : i)) });
      }
      if (!sel.has(g.item)) pick(g.item);
    } else if (g.t === "size") {
      if (sizing) commit({ items: cur.current.items.map((i) => (i.id === sizing.id ? { ...i, w: sizing.w, h: sizing.h } : i)) });
    } else if (g.t === "link") {
      const to = under(e, g.item.id);
      const { lines } = cur.current;
      if (to && !lines.some((l) => (l.a === g.item.id && l.b === to) || (l.b === g.item.id && l.a === to))) {
        commit({ lines: [...lines, newLine(g.item.id, to)] });
        haptic("tick");
      }
    } else if (g.t === "box") {
      const [a, b] = [world({ x: Math.min(p.x, g.from.x), y: Math.min(p.y, g.from.y) }), world({ x: Math.max(p.x, g.from.x), y: Math.max(p.y, g.from.y) })];
      setSelLine(null);
      setSel(new Set(hereNow().filter((i) => i.x < b.x && i.x + i.w > a.x && i.y < b.y && i.y + i.h > a.y && !(i.kind === "group" && i.x < a.x && i.y < a.y && i.x + i.w > b.x)).map((i) => i.id)));
    } else if (!g.moved && !(g.t === "move" && g.grip)) tap(p, g.item, g.shift, e.timeStamp);
    clear();
  };
  const tap = (p: Pt, id: string | null, shift: boolean, time: number) => {
    const twice = time - lastTap.current.time < 320 && Math.hypot(p.x - lastTap.current.x, p.y - lastTap.current.y) < 24;
    lastTap.current = { time: twice ? 0 : time, ...p };
    setSelLine(null);
    setMemos(null);
    const item = id ? cur.current.items.find((i) => i.id === id) : null;
    if (item?.kind === "folder" && !shift) return enter(item.id);
    if (ro) return void (item && (item.url || item.file) && open(item));
    if (!item || (item.kind === "group" && twice && world(p).y > item.y + 56)) {
      setEditing(null);
      setSel(new Set());
      if (twice) add("note", world(p));
      return;
    }
    if (shift) {
      const n = new Set(sel);
      if (!n.delete(item.id)) n.add(item.id);
      return setSel(n);
    }
    const again = one?.id === item.id;
    pick(item.id);
    if (item.kind === "note" || item.kind === "text" || (item.kind === "shape" && item.shape !== "divider") || (item.kind === "group" && world(p).y < item.y + 56)) {
      if (again || twice) setEditing(item.id);
    } else if (twice && (item.url || item.file)) void open(item);
  };

  // Tools can be tapped, or dragged onto the board.
  const toolDown = (kind: Kind) => (e: React.PointerEvent) => {
    if (e.button) return;
    const el = e.currentTarget as HTMLElement;
    const from = { x: e.clientX, y: e.clientY };
    let moved = false;
    const mv = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - from.x, m.clientY - from.y) < 10) return;
      if (!moved) el.setPointerCapture(e.pointerId);
      moved = true;
      setGhost({ kind, at: local(m) });
    };
    const end = (m: PointerEvent) => {
      el.removeEventListener("pointermove", mv);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      setGhost(null);
      if (!moved || m.type === "pointercancel") return;
      // The browser may send a click after the drag; that one must not add a second card.
      const swallow = (c: Event) => (c.preventDefault(), c.stopPropagation());
      el.addEventListener("click", swallow, { once: true, capture: true });
      window.setTimeout(() => el.removeEventListener("click", swallow, { capture: true }), 50);
      const r = root.current!.getBoundingClientRect();
      if (m.clientY < r.bottom - 90) add(kind, world(local(m)));
    };
    el.addEventListener("pointermove", mv);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };

  // ───────── Keyboard and paste ─────────
  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("input, textarea, select") || t.isContentEditable);
    const key = (e: KeyboardEvent) => {
      if (panel || typing(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const go = (f: () => void) => {
        e.preventDefault();
        f();
      };
      if (mod && k === "z") return go(() => step(e.shiftKey ? "next" : "back"));
      if (mod && k === "y") return go(() => step("next"));
      if (mod && k === "a") return go(() => setSel(new Set(hereNow().map((i) => i.id))));
      if (mod && k === "d" && sel.size) return go(duplicate);
      if (mod) return;
      if ((e.key === "Delete" || e.key === "Backspace") && (sel.size || selLine) && !ro) return go(remove);
      if (e.key === "Escape") return go(() => (memos ? setMemos(null) : styling ? setStyling(false) : sel.size || selLine ? (setSel(new Set()), setSelLine(null)) : folderItem && enter(folderItem.in)));
      if (e.key === "Enter" || e.key === " ") {
        const id = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-item]")?.dataset.item;
        if (!id) return;
        const it = cur.current.items.find((i) => i.id === id);
        return go(() => {
          if (it?.kind === "folder") enter(id);
          else if (ro) void (it && open(it));
          else if (!sel.has(id)) pick(id);
          else if (it && ["note", "text", "group", "shape"].includes(it.kind)) setEditing(id);
          else if (it) void open(it);
        });
      }
      const d = { arrowleft: [-8, 0], arrowright: [8, 0], arrowup: [0, -8], arrowdown: [0, 8] }[k];
      if (d && sel.size)
        return go(() => {
          const ids = withInside(hereNow(), sel);
          const s = e.shiftKey ? 5 : 1;
          commit({ items: cur.current.items.map((i) => (ids.has(i.id) ? { ...i, x: i.x + d[0] * s, y: i.y + d[1] * s } : i)) });
        });
    };
    const paste = (e: ClipboardEvent) => {
      if (panel || ro || typing(e.target)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      const text = e.clipboardData?.getData("text/plain")?.trim() ?? "";
      if (!files.length && !text) return;
      e.preventDefault();
      if (files.length) void (one && options.attachments && one.kind !== "folder" && one.kind !== "group" ? attach(one.id, files) : addFiles(files));
      else if (!addLink(text)) {
        const p = middle();
        addItems([newItem("note", p.x, p.y, topZ(), { text: text.slice(0, 20_000), w: 320, h: 200 })]);
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("paste", paste);
    };
  });
  // The page behind must not scroll or bounce.
  useEffect(() => {
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => void (document.documentElement.style.overflow = overflow);
  }, []);

  const shown = useMemo(() => {
    const here = itemsIn(board.items, folder);
    const list = sizing ? here.map((i) => (i.id === sizing.id ? sizing : i)) : here;
    return [...list].sort((a, b) => Number(b.kind === "group") - Number(a.kind === "group") || (a.kind === "group" ? b.w * b.h - a.w * a.h : a.z - b.z));
  }, [board.items, folder, sizing]);
  const near = people.filter((p) => p.f === folder);
  const pushed = new Map(near.flatMap((p) => (p.d ? p.d.i.map((id) => [id, p.d!] as const) : [])));
  const heldBy = new Map(near.flatMap((p) => p.s.map((id) => [id, p] as const)));
  const offset = (id: string): Pt => (drag?.ids.has(id) ? { x: drag.dx, y: drag.dy } : (pushed.get(id) ?? { x: 0, y: 0 }));
  const place = new Map(shown.map((i) => [i.id, { ...i, x: i.x + offset(i.id).x, y: i.y + offset(i.id).y }]));
  const stopEditing = useCallback(() => setEditing(null), []);
  const oneAt = one ? place.get(one.id)! : null;
  const colorable = chosen.length > 0 && chosen.every((i) => i.kind !== "text" && i.kind !== "image");
  const writable = chosen.length > 0 && chosen.every((i) => ["note", "text", "todo", "table", "shape"].includes(i.kind) && i.shape !== "divider");
  const line = selLine ? board.lines.find((l) => l.id === selLine) : undefined;
  const toScreen = (p: Pt): Pt => ({ x: p.x * view.k + view.x, y: p.y * view.k + view.y });
  const selBox = chosen.length ? bounds(chosen.flatMap((i) => place.get(i.id) ?? [])) : null;
  const remindItem = remind && !ro ? board.items.find((i) => i.id === remind.id) : undefined;
  const remindTask = remind?.task ? remindItem?.checks?.find((c) => c.id === remind.task) : undefined;
  const memoItem = memos ? place.get(memos) : undefined;
  const crumbs: Item[] = [];
  for (let f = folderItem; f && crumbs.length < 20; f = board.items.find((i) => i.id === f!.in)) crumbs.unshift(f);
  const everyone = [...new Map(people.map((p) => [p.key.split("~")[0], p])).values()];
  const pickFiles = () => {
    if (!one) return;
    pickFor.current = one.id;
    picker.current!.accept = "";
    picker.current!.click();
  };

  return (
    <div
      ref={root}
      data-dock
      data-testid="board-canvas"
      className="bd-canvas fixed inset-0 z-[55] overflow-hidden"
      style={{ backgroundSize: `${24 * view.k * (view.k < 0.5 ? 2 : 1)}px ${24 * view.k * (view.k < 0.5 ? 2 : 1)}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDragOver={(e) => {
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => e.target === root.current && setDropping(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        if (ro) return;
        const at = world(local(e));
        const files = [...e.dataTransfer.files];
        const on = cur.current.items.find((i) => i.id === under(e, ""));
        if (files.length && on?.kind === "folder") return void addFiles(files, { x: 0, y: 0 }, on.id);
        if (files.length && on && on.kind !== "group" && options.attachments) return void attach(on.id, files);
        if (files.length) return void addFiles(files, at);
        const text = (e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain")).trim();
        if (text && !addLink(text.split("\n")[0], at)) addItems([newItem("note", at.x, at.y, topZ(), { text: text.slice(0, 20_000) })]);
      }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {shown.map((i) => {
          const d = offset(i.id);
          return <Card key={i.id} item={i} dx={d.x} dy={d.y} selected={sel.has(i.id)} editing={editing === i.id} target={wire?.over === i.id || into === i.id} ro={ro} held={heldBy.get(i.id)?.color} inside={i.kind === "folder" ? board.items : undefined} db={db} drive={drive} onPatch={patch} onDone={stopEditing} onOpenFile={openRef} onRemind={options.reminders ? openRemind : undefined} />;
        })}
        <svg className="pointer-events-none absolute left-0 top-0 z-[1] overflow-visible" width="1" height="1" aria-hidden>
          <defs>
            <marker id="bd-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" fill="context-stroke" />
            </marker>
          </defs>
          {board.lines.map((l) => {
            const [a, b] = [place.get(l.a), place.get(l.b)];
            if (!a || !b) return null;
            const p = arrow(a, b);
            return (
              <g key={l.id} data-line={l.id} className="pointer-events-auto cursor-pointer">
                <line {...p} stroke="transparent" strokeWidth={24 / view.k} />
                <line {...p} stroke={selLine === l.id ? "var(--accent)" : (l.c ?? "var(--ink-3)")} strokeWidth={2} strokeDasharray={l.dash ? "7 6" : undefined} markerEnd="url(#bd-head)" />
              </g>
            );
          })}
          {wire && <line x1={wire.from.x + wire.from.w} y1={wire.from.y + wire.from.h / 2} x2={wire.to.x} y2={wire.to.y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 6" markerEnd="url(#bd-head)" />}
        </svg>
        {oneAt && !editing && !drag && !oneAt.lock && !ro && (
          <>
            <Handle name="size" label="Resize" x={oneAt.x + oneAt.w} y={oneAt.y + oneAt.h} k={view.k} />
            <Handle name="link" label="Drag to another card to connect" x={oneAt.x + oneAt.w} y={oneAt.y + oneAt.h / 2} k={view.k} />
          </>
        )}
      </div>
      {shown.map((i) => {
        if (!i.memos?.length) return null;
        const p = place.get(i.id)!;
        const c = toScreen({ x: p.x + p.w, y: p.y });
        return (
          <button key={i.id} type="button" data-chrome data-memo={i.id} title={i.memos[i.memos.length - 1].t} aria-label={`${i.memos.length} small note${i.memos.length === 1 ? "" : "s"}`} onClick={() => setMemos(memos === i.id ? null : i.id)} className="absolute z-[3] flex h-7 items-center gap-1 rounded-[10px] rounded-es-[3px] bg-[#ffd84d] px-2 text-xs font-semibold text-[#1c1a17] shadow-[0_2px_6px_rgb(0_0_0/0.18)] before:absolute before:-inset-2" style={{ left: c.x - 14, top: c.y - 18 }}>
            <MessageSquareText className="h-3.5 w-3.5" /> {i.memos.length}
          </button>
        );
      })}
      {near.map((p) => {
        const c = toScreen(p);
        return (
          <div key={p.key} aria-hidden data-testid="cursor" className="pointer-events-none absolute left-0 top-0 z-[4] transition-transform duration-100 ease-linear" style={{ transform: `translate(${c.x}px, ${c.y}px)` }}>
            <svg width="18" height="20" viewBox="0 0 18 20"><path d="M2 1L16 10L9.5 11.5L6.5 18Z" fill={p.color} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            <span className="absolute left-4 top-4 max-w-36 truncate rounded-[8px] px-2 py-0.5 text-xs font-medium text-white" style={{ background: p.color }}>{p.name}</span>
          </div>
        );
      })}
      {selBox && !drag && !sizing && !wire && !ro && (
        <SideTools
          box={{ ...toScreen(selBox), w: selBox.w * view.k, h: selBox.h * view.k }}
          screen={screen}
          notes={!!one && options.notes}
          canAttach={!!one && (options.attachments || one.kind === "folder" || one.kind === "group")}
          locked={chosen.every((i) => i.lock)}
          onNote={() => setMemos(one!.id)}
          onAttach={pickFiles}
          onCopy={duplicate}
          onDelete={remove}
          onMore={() => setPanel("item")}
        />
      )}
      {memoItem && <Memos key={memoItem.id} item={memoItem} at={toScreen({ x: memoItem.x + memoItem.w, y: memoItem.y })} screen={screen} me={me.name} canEdit={!ro} canClear={!board.from} onChange={(m) => patch(memoItem.id, { memos: m })} onClose={() => setMemos(null)} />}
      {styling && chosen.length > 0 && !ro && (
        <StylePanel
          chosen={chosen}
          onStyle={restyle}
          onColor={recolor}
          onShape={(shape) => edit({ shape })}
          onReset={() => commit({ items: cur.current.items.map((i) => (sel.has(i.id) ? { ...i, st: undefined, size: undefined, bold: undefined, align: undefined } : i)) })}
          onClose={() => setStyling(false)}
        />
      )}
      {marquee && <div className="pointer-events-none absolute rounded-[8px] border border-accent bg-accent/10" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
      {ghost && (
        <div className="bd pointer-events-none absolute z-10 grid h-16 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[18px] text-sm text-ink opacity-90" style={{ left: ghost.at.x, top: ghost.at.y }}>
          {ADD.find((a) => a.kind === ghost.kind)!.label}
        </div>
      )}
      {!shown.length && !dropping && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-8 text-center">
          <div>
            <p className="text-xl font-semibold text-ink">{folder ? "This folder is empty" : "Your board is empty"}</p>
            <p className="mx-auto mt-2 max-w-xs text-[15px] leading-6 text-ink-2">{ro ? "Nothing has been added yet." : "Tap a button below to add something, or double-tap anywhere to write a note."}</p>
          </div>
        </div>
      )}
      {dropping && <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-[28px] border-2 border-dashed border-accent bg-accent/8 text-lg font-semibold text-ink">Drop to add</div>}

      {/* Top */}
      <div data-chrome className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] [&>*]:pointer-events-auto">
        <div className="glass flex h-12 min-w-0 items-center rounded-[18px] px-1">
          <Tool label={folderItem ? "Back" : "Back to boards"} onClick={() => (folderItem ? enter(folderItem.in) : void save().then(onBack))}>
            <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />
          </Tool>
          {crumbs.length > 0 && (
            <button type="button" onClick={() => enter(crumbs.length > 1 ? crumbs[crumbs.length - 2].id : undefined)} className="hidden h-10 max-w-36 truncate rounded-[10px] px-1.5 text-[15px] text-ink-2 hover:text-ink sm:block">
              {(crumbs.length > 1 ? crumbs[crumbs.length - 2].text : board.name) || "Board"} /
            </button>
          )}
          {folderItem && <Folder className="ms-1 h-[18px] w-[18px] shrink-0 text-accent" strokeWidth={1.75} />}
          <input
            aria-label={folderItem ? "Folder name" : "Board name"}
            data-testid="board-name"
            value={folderItem ? (folderItem.text ?? "") : board.name}
            placeholder={folderItem ? "New folder" : "Board name"}
            readOnly={ro}
            maxLength={120}
            onChange={(e) => (folderItem ? patch(folderItem.id, { text: e.target.value }) : change({ ...cur.current, name: e.target.value, u: Math.max(Date.now(), cur.current.u + 1) }, "name"))}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="w-[min(26vw,16rem)] min-w-0 truncate rounded-[10px] bg-transparent px-1 text-[15px] font-semibold text-ink outline-none"
          />
          <BoardSwitcher boards={boards.map((b) => (b.id === board.id ? { ...b, name: board.name } : b))} current={board.id} onPick={(id) => void save().then(() => onSwitch(id))} onNew={() => void save().then(onNew)} onAll={() => void save().then(onBack)} />
        </div>
        <div className="flex shrink-0 gap-2">
          <div className="hidden lg:flex">{offline && shared ? <span className="glass flex h-12 items-center rounded-[18px] px-4 text-sm text-ink-2">Offline. Changes are kept here.</span> : status}</div>
          {everyone.length > 0 && (
            <div className="hidden items-center ps-2 sm:flex" data-testid="people" aria-label={`Also here: ${everyone.map((p) => p.name).join(", ")}`} role="img">
              {everyone.slice(0, 4).map((p) => (
                <span key={p.key} title={p.name}><Face name={p.name} color={p.color} className="-ms-2 border-2 border-paper" /></span>
              ))}
              {everyone.length > 4 && <span className="ms-1 text-sm text-ink-2">+{everyone.length - 4}</span>}
            </div>
          )}
          {!board.from && (options.sharing || board.live) && (
            <button type="button" data-testid="share" aria-label="Share" onClick={() => setPanel("share")} className="flex max-[359px]:hidden h-12 items-center gap-2 rounded-[18px] bg-accent px-3.5 text-sm font-medium text-accent-ink active:scale-[0.98] md:px-4">
              <UserPlus className="h-[18px] w-[18px]" /> <span className="hidden md:inline">{board.live ? "Shared" : "Share"}</span>
            </button>
          )}
          {ro && <span className="glass flex h-12 items-center gap-2 rounded-[18px] px-3.5 text-sm text-ink-2"><Eye className="h-4 w-4" /> View only</span>}
          <div className="glass flex h-12 items-center rounded-[18px] px-1">
            {!ro && <><Tool label="Undo" disabled={!hist.back.length} onClick={() => step("back")}>
              <Undo2 className="h-[18px] w-[18px]" />
            </Tool>
            <Tool label="Redo" disabled={!hist.next.length} onClick={() => step("next")}>
              <Redo2 className="h-[18px] w-[18px]" />
            </Tool></>}
            <Tool label="Light or dark" className="hidden sm:grid" onClick={lightDark}>
              <Sun className="h-[18px] w-[18px] dark:hidden" /><Moon className="hidden h-[18px] w-[18px] dark:block" />
            </Tool>
            {full.available && (
              <Tool label={full.on ? "Leave full screen" : "Full screen"} className="hidden sm:grid" onClick={full.toggle}>
                {full.on ? <Minimize className="h-[18px] w-[18px]" /> : <Maximize className="h-[18px] w-[18px]" />}
              </Tool>
            )}
            <Tool label="Board options" onClick={() => setPanel("menu")}>
              <Ellipsis className="h-5 w-5" />
            </Tool>
          </div>
        </div>
      </div>

      {/* Zoom, larger screens; phones pinch */}
      <div data-chrome className="glass absolute bottom-4 end-4 hidden h-12 items-center rounded-[18px] px-1 lg:flex">
        <Tool label="Zoom out" onClick={() => zoomAt(centre(root.current!), viewRef.current.k / 1.25)}>
          <Minus className="h-4 w-4" />
        </Tool>
        <span className="tabular w-11 text-center text-[13px] text-ink-2">{Math.round(view.k * 100)}%</span>
        <Tool label="Zoom in" onClick={() => zoomAt(centre(root.current!), viewRef.current.k * 1.25)}>
          <Plus className="h-4 w-4" />
        </Tool>
        <Tool label="Show everything" onClick={() => show(hereNow())}>
          <ScanSearch className="h-[18px] w-[18px]" />
        </Tool>
      </div>

      {/* Bottom: add things, or change what is selected */}
      <div data-chrome className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {ro ? null : line ? (
          <div role="toolbar" aria-label="Arrow" className="glass pointer-events-auto flex h-16 max-w-full items-center gap-1 overflow-x-auto rounded-[24px] px-3 [scrollbar-width:none]">
            <div className="shrink-0"><Swatches label="Arrow colour" list={["#c22333", "#1f6fc4", "#23804d", "#6a4bc4"]} value={line.c} onPick={(c) => restyleLine({ c })} onAuto={() => restyleLine({ c: undefined })} /></div>
            <button type="button" aria-pressed={!!line.dash} onClick={() => restyleLine({ dash: !line.dash })} className={cn("h-10 shrink-0 rounded-[12px] px-3 text-sm text-ink", line.dash && "bg-surface-2")}>Dashed</button>
            <Tool label="Delete" big onClick={remove}>
              <Trash2 className="h-[18px] w-[18px] text-danger" />
            </Tool>
          </div>
        ) : chosen.length > 0 ? (
          <div role="toolbar" aria-label="Selected" data-testid="board-selection" className="glass pointer-events-auto flex h-16 max-w-full items-center gap-0.5 overflow-x-auto rounded-[24px] px-2 [scrollbar-width:none]">
            {colorable && (
              <button type="button" aria-label="Colour" aria-expanded={hues} onClick={() => setHues(!hues)} className="grid h-12 w-11 shrink-0 place-items-center md:hidden">
                <span className={cn(`bd bd-${chosen[0].color ?? "plain"} h-6 w-6 rounded-full`, (chosen[0].color ?? "plain") === "plain" ? "!border-line-strong" : "!bg-[var(--h)]", hues && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} />
              </button>
            )}
            {colorable &&
              COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={!chosen[0].st?.fill && (chosen[0].color ?? "plain") === c} onClick={() => (recolor(c), setHues(false))} className={cn("h-11 w-9 shrink-0 place-items-center md:grid", hues ? "grid" : "hidden")}>
                  <span className={cn(`bd bd-${c} h-6 w-6 rounded-full`, c === "plain" ? "!border-line-strong" : "!bg-[var(--h)]", !chosen[0].st?.fill && (chosen[0].color ?? "plain") === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} />
                </button>
              ))}
            {colorable && <Split />}
            <div className={cn("items-center gap-0.5 md:flex", hues && colorable ? "hidden" : "flex")}>
              {writable && (
                <>
                  <Tool label="Bigger text" big onClick={() => restyle({ px: SIZES.find((n) => n > look(chosen[0]).px) ?? SIZES[0] })}>
                    <ALargeSmall className="h-5 w-5" />
                  </Tool>
                  <Tool label="Bold" big pressed={look(chosen[0]).wt >= 600} onClick={() => restyle({ wt: look(chosen[0]).wt >= 600 ? 400 : 700 })}>
                    <Bold className="h-[18px] w-[18px]" />
                  </Tool>
                </>
              )}
              {options.style && <button type="button" data-testid="open-style" aria-pressed={styling} onClick={() => setStyling(!styling)} className={cn("flex h-12 shrink-0 items-center gap-2 rounded-[14px] px-3 text-sm font-medium text-ink hover:bg-surface-2", styling && "bg-surface-2")}>
                <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} /> Style
              </button>}
              {one && (one.file || one.url) && (
                <Tool label={one.kind === "file" ? "Open or download" : "Open"} big onClick={() => void open(one)}>
                  {one.kind === "file" ? <Download className="h-[18px] w-[18px]" /> : <ExternalLink className="h-[18px] w-[18px]" />}
                </Tool>
              )}
              {chosen.every((i) => i.kind === "todo" || i.kind === "table") && (
                <Tool label="Download as Excel" big onClick={() => excel(chosen)}>
                  <SheetIcon className="h-[18px] w-[18px]" />
                </Tool>
              )}
              <Tool label="AI" big onClick={() => setPanel("ai")}>
                <Sparkles className="h-[18px] w-[18px] text-accent" />
              </Tool>
            </div>
          </div>
        ) : (
          <div role="toolbar" aria-label="Add to board" data-testid="board-tools" className="glass pointer-events-auto flex h-[68px] items-center gap-0.5 rounded-[24px] px-2">
            {ADD.filter((a) => options.elements[a.kind]).map(({ kind, label, icon: Icon, main }) => (
              <button key={kind} type="button" data-testid={`add-${kind}`} onPointerDown={toolDown(kind)} onClick={() => add(kind)} className={cn("h-14 w-[60px] max-[359px]:w-[54px] touch-none flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] font-medium text-ink transition-colors hover:bg-surface-2", main ? "flex" : "hidden md:flex")}>
                <Icon className="h-5 w-5" strokeWidth={1.75} /> {label}
              </button>
            ))}
            <button type="button" data-testid="add-more" onClick={() => setPanel("more")} className="flex h-14 w-[60px] max-[359px]:w-[54px] flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] font-medium text-ink hover:bg-surface-2 md:hidden">
              <Plus className="h-5 w-5" strokeWidth={1.75} /> More
            </button>
            <button type="button" data-testid="board-ai" onClick={() => setPanel("ai")} className="flex h-14 w-[60px] max-[359px]:w-[54px] flex-col items-center justify-center gap-1 rounded-[18px] bg-accent/10 text-[11px] font-medium text-accent">
              <Sparkles className="h-5 w-5" strokeWidth={1.75} /> AI
            </button>
          </div>
        )}
      </div>

      <div data-chrome>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          data-testid="board-files"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            const on = pickFor.current ? cur.current.items.find((i) => i.id === pickFor.current) : undefined;
            if (on?.kind === "folder") void addFiles(files, { x: 0, y: 0 }, on.id);
            else if (on && on.kind !== "group") void attach(on.id, files);
            else void addFiles(files, on ? { x: on.x + on.w / 2, y: on.y + on.h / 2 } : pickAt.current);
            pickFor.current = null;
            e.target.value = "";
          }}
        />
        <Sheet open={panel === "more"} onClose={() => setPanel(null)} title="Add to board">
          <h2 className="text-lg font-semibold text-ink">Add to your board</h2>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {ADD.filter((a) => !a.main && options.elements[a.kind]).map(({ kind, label, icon: Icon }) => (
              <button key={kind} type="button" data-testid={`more-${kind}`} onClick={() => add(kind)} className="flex h-24 flex-col items-center justify-center gap-2 rounded-[18px] border border-line bg-surface text-sm font-medium text-ink active:scale-[0.98]">
                <Icon className="h-5 w-5 text-accent" strokeWidth={1.75} /> {label}
              </button>
            ))}
            <button type="button" onClick={() => setPanel("mine")} className="flex h-24 flex-col items-center justify-center gap-2 rounded-[18px] border border-line bg-surface text-sm font-medium text-ink active:scale-[0.98]">
              <FolderOpen className="h-5 w-5 text-accent" strokeWidth={1.75} /> My files
            </button>
          </div>
        </Sheet>
        <Sheet open={panel === "menu"} onClose={() => setPanel(null)} title="Board options">
          <h2 className="text-lg font-semibold text-ink">Board options</h2>
          <div className="mt-3 sm:hidden">{status}</div>
          <div className="mt-3 grid gap-1">
            {!board.from && (options.sharing || board.live) && <Row icon={UserPlus} label="Share" onClick={() => setPanel("share")} />}
            <Row icon={Moon} label="Switch light or dark" onClick={lightDark} />
            {full.available && <Row icon={full.on ? Minimize : Maximize} label={full.on ? "Leave full screen" : "Full screen"} onClick={() => (setPanel(null), full.toggle())} />}
            <Row icon={ScanSearch} label="Show everything" onClick={() => (setPanel(null), show(hereNow()))} />
            {!ro && <Row icon={FolderOpen} label="Add from My files" onClick={() => setPanel("mine")} />}
            <Row icon={ImageDown} label="Save as a picture" onClick={() => (setPanel(null), void boardPicture({ ...cur.current, items: hereNow() }, db).then((b) => saveBlob(b, `${fileName(board.name)}.png`), (e: Error) => toast.error(e.message)))} />
            <Row icon={SheetIcon} label="Download lists and tables as Excel" onClick={() => (setPanel(null), excel(cur.current.items))} />
          </div>
          <p className="mt-4 text-[13px] leading-5 text-ink-2">Drag a card, or the dots beside it, to move it. Drop it on a folder to put it inside. Drag the dot on its side to another card to connect them. Pinch to zoom, or hold Ctrl and scroll. Hold Shift and drag to select several.</p>
        </Sheet>
        <Sheet open={panel === "link"} onClose={() => setPanel(null)} title="Add a link">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(new FormData(e.currentTarget).get("url") ?? "");
              if (addLink(v, pickAt.current ?? undefined)) setPanel(null);
              else toast.error("That doesn't look like a web address.");
            }}
          >
            <h2 className="text-lg font-semibold text-ink">Add a link</h2>
            <input name="url" inputMode="url" autoComplete="off" aria-label="Web address" placeholder="example.com/page" className="mt-4 h-12 w-full rounded-[14px] border border-line bg-surface px-4 text-base text-ink outline-none focus:border-accent" />
            <Button type="submit" size="lg" className="mt-3 w-full">Add link</Button>
          </form>
        </Sheet>
        <Sheet open={panel === "mine"} onClose={() => setPanel(null)} title="My files">
          <MyFiles onPick={(f) => (setPanel(null), void addFiles([new File([f.blob], f.name, { type: f.type })]))} />
        </Sheet>
        <Sheet open={panel === "item" && chosen.length > 0} onClose={() => setPanel(null)} title="More actions">
          <MorePanel
            chosen={chosen}
            folders={board.items.filter((i) => i.kind === "folder" && i.id !== folder && !withFolders(board.items, sel).has(i.id))}
            inFolder={!!folder}
            tagging={options.tags}
            canFolder={options.elements.folder}
            onTags={(tags) => edit({ tags })}
            onLock={() => (setPanel(null), edit({ lock: !chosen.every((i) => i.lock) }))}
            onOrder={order}
            onNewFolder={newFolder}
            onMove={move2}
            onRemind={one && options.reminders ? () => (setPanel(null), openRemind(one.id)) : undefined}
          />
        </Sheet>
        <Sheet open={!!remindItem} onClose={() => setRemind(null)} title="Reminder">
          {remindItem && (
            <RemindPanel
              key={`${remindItem.id}${remind?.task ?? ""}`}
              title={remindTask?.t || cardTitle(remindItem)}
              at={remindTask ? remindTask.r : remindItem.r}
              onSet={(at) => {
                patch(remindItem.id, remindTask ? { checks: remindItem.checks!.map((c) => (c.id === remindTask.id ? { ...c, r: at } : c)) } : { r: at });
                setRemind(null);
                toast(at ? `Reminder set for ${whenShort(at)}` : "Reminder removed", { duration: 2500 });
              }}
            />
          )}
        </Sheet>
        <Sheet open={panel === "share"} onClose={() => setPanel(null)} title="Share">
          <SharePanel board={board} me={me} tree={tree} driveOn={!!drive} driveAvailable={driveAvailable} onConnectDrive={onConnectDrive} onLive={(on) => void setLive(on)} />
        </Sheet>
        <AiPanel open={panel === "ai"} onClose={() => setPanel(null)} board={folder ? { ...board, items: board.items.filter((i) => i.id !== folder && withFolders(board.items, new Set([folder])).has(i.id)) } : board} here={shown} selected={chosen} onAdd={(list) => (addItems(list), show(list))} />
      </div>
    </div>
  );
}

const SIZES = [12, 15, 18, 22, 28, 36, 48, 64];
const setLinks = (i: Item, f: (r: FileRef) => FileRef): Item => (i.file || i.files ? { ...i, ...(i.file ? { file: f(i.file) } : {}), ...(i.files ? { files: i.files.map(f) } : {}) } : i);
const fileName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "Board";
const centre = (el: HTMLElement): Pt => ({ x: el.clientWidth / 2, y: el.clientHeight / 2 });
/** The chosen cards plus everything inside chosen sections. */
function withInside(items: Item[], ids: ReadonlySet<string>): Set<string> {
  const all = new Set(ids);
  for (const g of items) if (g.kind === "group" && ids.has(g.id)) insideGroup(items, g).forEach((i) => all.add(i.id));
  return all;
}

function Tool({ label, big, className, pressed, disabled, onClick, children }: { label: string; big?: boolean; className?: string; pressed?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick} className={cn("grid shrink-0 place-items-center rounded-[14px] text-ink transition-colors hover:bg-surface-2 disabled:opacity-35", big ? "h-12 w-11" : "h-10 w-10", pressed && "bg-surface-2", className)}>
      {children}
    </button>
  );
}
const Split = () => <span className="mx-1 h-7 w-px shrink-0 bg-line max-md:hidden" aria-hidden />;
function Row({ icon: Icon, label, onClick }: { icon: typeof Plus; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 items-center gap-3 rounded-[14px] px-3 text-start text-[15px] text-ink hover:bg-surface-2">
      <Icon className="h-[18px] w-[18px] text-ink-2" strokeWidth={1.75} /> {label}
    </button>
  );
}
function Handle({ name, label, x, y, k }: { name: string; label: string; x: number; y: number; k: number }) {
  return (
    <span data-handle={name} title={label} className={cn("absolute z-[3] grid h-9 w-9 place-items-center", name === "size" ? "cursor-nwse-resize" : "cursor-crosshair")} style={{ left: x - 18, top: y - 18, transform: `scale(${1 / k})` }}>
      <span className={cn("border-2 border-accent bg-surface", name === "size" ? "h-3.5 w-3.5 rounded-[5px]" : "h-3 w-3 rounded-full")} />
    </span>
  );
}
function MyFiles({ onPick }: { onPick: (f: LocalFile) => void }) {
  const [files, setFiles] = useState<LocalFile[] | null>(null);
  useEffect(() => void listLocalFiles().then(setFiles, () => setFiles([])), []);
  return (
    <>
      <h2 className="text-lg font-semibold text-ink">My files</h2>
      {files?.length === 0 && <p className="mt-3 text-[15px] text-ink-2">Files you make with the tools show up here.</p>}
      <ul className="mt-3 grid gap-1">
        {files?.slice(0, 60).map((f) => (
          <li key={f.id}>
            <button type="button" onClick={() => onPick(f)} className="flex h-14 w-full items-center gap-3 rounded-[14px] px-3 text-start hover:bg-surface-2">
              <FileText className="h-5 w-5 shrink-0 text-accent" strokeWidth={1.75} />
              <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{f.name}</span>
              <span className="text-xs text-ink-2">{formatBytes(f.size)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
