"use client";
import { ArrowUpToLine, Bold, ChevronLeft, Copy, Download, Ellipsis, ExternalLink, FileText, FolderOpen, Frame, ImageDown, ImagePlus, Link2, ListTodo, Maximize, Minus, Plus, Redo2, Sheet as SheetIcon, Sparkles, StickyNote, Table2, Trash2, Type, Undo2, ALargeSmall } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/tools/notes/sheet";
import { Button } from "@/components/ui/button";
import { bounds, COLORS, insideGroup, mergeBoards, newId, newItem, newLine, sheetsOf, snap, toUrl, withContent, type Board, type Content, type Item, type Kind } from "@/lib/boards/model";
import { buildXlsx } from "@/lib/boards/xlsx";
import { readBoardFile, type BoardsDb } from "@/lib/client/boards-db";
import type { DriveSync } from "@/lib/client/boards-drive";
import { haptic } from "@/lib/client/haptics";
import { listLocalFiles, type LocalFile } from "@/lib/client/local-store";
import { cn } from "@/lib/utils/cn";
import { formatBytes } from "@/lib/utils/format";
import { AiPanel } from "./ai-panel";
import { Card } from "./card";
import { arrow, boardPicture } from "./draw";
import { openFile, saveBlob } from "./files";

type View = { x: number; y: number; k: number };
type Pt = { x: number; y: number };
type Gesture =
  | { t: "pan"; from: Pt; view: View; moved: boolean; item: string | null; time: number; shift: boolean }
  | { t: "move"; from: Pt; ids: Set<string>; item: string; moved: boolean; shift: boolean; last: Pt; time: number }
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
  { kind: "group", label: "Group", icon: Frame },
];

export function Canvas({ initial, db, drive, status, onBack, onSaved }: { initial: Board; db: BoardsDb; drive: DriveSync | null; status: ReactNode; onBack: () => void; onSaved: () => void }) {
  const [board, setBoard] = useState(initial);
  const cur = useRef(initial);
  const [view, setViewState] = useState<View>({ x: 0, y: 0, k: 1 });
  const viewRef = useRef(view);
  const [sel, setSel] = useState<ReadonlySet<string>>(new Set());
  const [selLine, setSelLine] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ ids: Set<string>; dx: number; dy: number } | null>(null);
  const [sizing, setSizing] = useState<Item | null>(null);
  const [wire, setWire] = useState<{ from: Item; to: Pt; over: string | null } | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [ghost, setGhost] = useState<{ kind: Kind; at: Pt } | null>(null);
  const [panel, setPanel] = useState<"more" | "menu" | "link" | "mine" | "ai" | null>(null);
  const [hues, setHues] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [hist, setHist] = useState<{ back: Content[]; next: Content[] }>({ back: [], next: [] });
  const root = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Pt>());
  const lastTap = useRef({ time: 0, x: 0, y: 0 });
  const picker = useRef<HTMLInputElement>(null);
  const pickAt = useRef<Pt | null>(null);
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
        if (JSON.stringify(m) === JSON.stringify(cur.current)) return;
        cur.current = m;
        setBoard(m);
      }),
    );
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      off();
      flush();
    };
  }, [db, save]);

  // ───────── Changing things ─────────
  const remember = useCallback(() => {
    const { items, lines } = cur.current;
    setHist((h) => ({ back: [...h.back.slice(-79), { items, lines }], next: [] }));
  }, []);
  const commit = useCallback(
    (c: Partial<Content>) => {
      remember();
      put(withContent(cur.current, { items: c.items ?? cur.current.items, lines: c.lines ?? cur.current.lines }));
    },
    [put, remember],
  );
  /** Typing makes one undo step per pause, not one per letter. */
  const typed = useRef({ id: "", at: 0 });
  const patch = useCallback(
    (id: string, p: Partial<Item>) => {
      const now = Date.now();
      if (typed.current.id !== id || now - typed.current.at > 1500) remember();
      typed.current = { id, at: now };
      put(withContent(cur.current, { items: cur.current.items.map((i) => (i.id === id ? { ...i, ...p } : i)), lines: cur.current.lines }));
    },
    [put, remember],
  );
  const step = useCallback(
    (dir: "back" | "next") => {
      const from = hist[dir];
      const to = from[from.length - 1];
      if (!to) return;
      const now = { items: cur.current.items, lines: cur.current.lines };
      setHist(dir === "back" ? { back: from.slice(0, -1), next: [...hist.next, now] } : { next: from.slice(0, -1), back: [...hist.back, now] });
      typed.current.id = "";
      setEditing(null);
      setSel(new Set());
      put(withContent(cur.current, to));
    },
    [hist, put],
  );
  const topZ = () => Math.max(0, ...cur.current.items.map((i) => i.z)) + 1;
  const pick = (id: string) => {
    setHues(false);
    setSelLine(null);
    setSel(new Set([id]));
  };
  const middle = useCallback((): Pt => {
    const r = root.current!.getBoundingClientRect();
    return world({ x: r.width / 2, y: r.height / 2 - 20 });
  }, [world]);

  const addItems = useCallback(
    (list: Item[]) => {
      if (!list.length) return;
      commit({ items: [...cur.current.items, ...list] });
      setSelLine(null);
      setSel(new Set(list.map((i) => i.id)));
      haptic("tick");
    },
    [commit],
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
    if (cur.current.items.length) show(cur.current.items, 0.8);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the board opens
  }, []);

  const addFiles = useCallback(
    async (files: Iterable<File>, at?: Pt | null) => {
      const p = at ?? middle();
      const made: Item[] = [];
      let n = 0;
      for (const f of files) {
        try {
          const { file, image } = await readBoardFile(f);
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
      addItems(made);
      void navigator.storage?.persist?.().catch(() => false);
    },
    [addItems, db, middle],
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
      if (kind === "image" || kind === "file") {
        pickAt.current = at ?? null;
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
      const taken = !at && cur.current.items.some((i) => Math.abs(i.x + i.w / 2 - p.x) < 24 && Math.abs(i.y + i.h / 2 - p.y) < 24);
      const it = newItem(kind, p.x + (taken ? 40 : 0), p.y + (taken ? 40 : 0), topZ());
      addItems([it]);
      if (kind === "note" || kind === "text" || kind === "group") setEditing(it.id);
    },
    [addItems, middle],
  );

  const chosen = useMemo(() => board.items.filter((i) => sel.has(i.id)), [board.items, sel]);
  const one = chosen.length === 1 ? chosen[0] : null;
  const remove = useCallback(() => {
    const { items, lines } = cur.current;
    if (selLine) commit({ lines: lines.filter((l) => l.id !== selLine) });
    else if (sel.size) commit({ items: items.filter((i) => !sel.has(i.id)), lines: lines.filter((l) => !sel.has(l.a) && !sel.has(l.b)) });
    setSel(new Set());
    setSelLine(null);
    setEditing(null);
  }, [commit, sel, selLine]);
  const duplicate = useCallback(() => {
    const items = cur.current.items;
    const ids = withInside(items, sel);
    let z = topZ();
    addItems(items.filter((i) => ids.has(i.id)).map((i) => ({ ...i, id: newId(), x: i.x + 32, y: i.y + 32, z: z++, checks: i.checks?.map((c) => ({ ...c, id: newId() })) })));
  }, [addItems, sel]);
  const change = (p: Partial<Item>) => commit({ items: cur.current.items.map((i) => (sel.has(i.id) ? { ...i, ...p } : i)) });
  const front = () => {
    const z = topZ();
    commit({ items: cur.current.items.map((i) => (sel.has(i.id) ? { ...i, z } : i)) });
  };
  const open = async (i: Item) => {
    if (i.url && toUrl(i.url)) window.open(i.url, "_blank", "noopener,noreferrer");
    else if (i.file && !(await openFile(db, drive, i.file).catch(() => false))) toast("This file is on your other device", { description: "Connect Google Drive on both devices to open it here." });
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
      setDrag({ ids: g.ids, dx: snap(p.x - g.from.x), dy: snap(p.y - g.from.y) });
    } else if (g.t === "size") {
      const p = world(g.last);
      const min = g.item.kind === "text" ? 80 : g.item.kind === "group" ? 160 : 120;
      const w = Math.max(min, snap(g.item.w + p.x - g.from.x));
      const h = g.item.kind === "image" ? Math.round((w * g.item.h) / g.item.w) : Math.max(g.item.kind === "text" ? 40 : 72, snap(g.item.h + p.y - g.from.y));
      setSizing({ ...g.item, w, h });
    }
  }, [world]);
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
  };
  const down = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-chrome]") || (e.pointerType === "mouse" && e.button === 2)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      clear();
      gesture.current = { t: "pinch", view: viewRef.current, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
      return;
    }
    if (pointers.current.size > 2 || t.closest("[data-stop]")) return;
    const el = t.closest<HTMLElement>("[data-item]");
    const item = el && cur.current.items.find((i) => i.id === el.dataset.item);
    const handle = t.closest<HTMLElement>("[data-handle]")?.dataset.handle;
    if (editing && editing !== item?.id) (document.activeElement as HTMLElement | null)?.blur?.();
    if (handle && one) {
      root.current!.setPointerCapture(e.pointerId);
      gesture.current = handle === "size" ? { t: "size", from: world(p), item: one, last: p } : { t: "link", item: one, last: p };
      return;
    }
    const line = t.closest<SVGElement>("[data-line]")?.dataset.line;
    if (line) {
      setSel(new Set());
      setSelLine(line);
      return;
    }
    const mid = e.pointerType === "mouse" && e.button === 1;
    // A group is moved by its name, or anywhere once it is selected; otherwise its open space scrolls the board.
    const grab = item && !mid && (item.kind !== "group" || sel.has(item.id) || t.closest("[data-grouphead]") || e.pointerType === "mouse");
    if (grab) {
      const ids = withInside(cur.current.items, sel.has(item.id) ? sel : new Set([item.id]));
      gesture.current = { t: "move", from: world(p), ids, item: item.id, moved: false, shift: e.shiftKey, last: p, time: e.timeStamp };
    } else if (e.shiftKey && e.pointerType === "mouse" && !item) gesture.current = { t: "box", from: p, last: p };
    else gesture.current = { t: "pan", from: p, view: viewRef.current, moved: false, item: item?.id ?? null, time: e.timeStamp, shift: e.shiftKey };
  };
  const move = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    const was = pointers.current.get(e.pointerId)!;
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
    void was;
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
      setSel(new Set(cur.current.items.filter((i) => i.x < b.x && i.x + i.w > a.x && i.y < b.y && i.y + i.h > a.y && !(i.kind === "group" && i.x < a.x && i.y < a.y && i.x + i.w > b.x)).map((i) => i.id)));
    } else if (!g.moved) tap(p, g.item, g.shift, e.timeStamp);
    clear();
  };
  const tap = (p: Pt, id: string | null, shift: boolean, time: number) => {
    const twice = time - lastTap.current.time < 320 && Math.hypot(p.x - lastTap.current.x, p.y - lastTap.current.y) < 24;
    lastTap.current = { time: twice ? 0 : time, ...p };
    setSelLine(null);
    const item = id ? cur.current.items.find((i) => i.id === id) : null;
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
    if (item.kind === "note" || item.kind === "text" || (item.kind === "group" && world(p).y < item.y + 56)) {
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
      if (mod && k === "a") return go(() => setSel(new Set(cur.current.items.map((i) => i.id))));
      if (mod && k === "d" && sel.size) return go(duplicate);
      if (mod) return;
      if ((e.key === "Delete" || e.key === "Backspace") && (sel.size || selLine)) return go(remove);
      if (e.key === "Escape") return go(() => (setSel(new Set()), setSelLine(null)));
      if (e.key === "Enter" || e.key === " ") {
        const id = (e.target as HTMLElement | null)?.closest?.<HTMLElement>("[data-item]")?.dataset.item;
        if (!id) return;
        const it = cur.current.items.find((i) => i.id === id);
        return go(() => {
          if (!sel.has(id)) pick(id);
          else if (it && (it.kind === "note" || it.kind === "text" || it.kind === "group")) setEditing(id);
          else if (it) void open(it);
        });
      }
      const d = { arrowleft: [-8, 0], arrowright: [8, 0], arrowup: [0, -8], arrowdown: [0, 8] }[k];
      if (d && sel.size)
        return go(() => {
          const ids = withInside(cur.current.items, sel);
          const s = e.shiftKey ? 5 : 1;
          commit({ items: cur.current.items.map((i) => (ids.has(i.id) ? { ...i, x: i.x + d[0] * s, y: i.y + d[1] * s } : i)) });
        });
    };
    const paste = (e: ClipboardEvent) => {
      if (panel || typing(e.target)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      const text = e.clipboardData?.getData("text/plain")?.trim() ?? "";
      if (!files.length && !text) return;
      e.preventDefault();
      if (files.length) void addFiles(files);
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
    const list = sizing ? board.items.map((i) => (i.id === sizing.id ? sizing : i)) : board.items;
    return [...list].sort((a, b) => Number(b.kind === "group") - Number(a.kind === "group") || (a.kind === "group" ? b.w * b.h - a.w * a.h : a.z - b.z));
  }, [board.items, sizing]);
  const place = useMemo(() => new Map(shown.map((i) => [i.id, drag?.ids.has(i.id) ? { ...i, x: i.x + drag.dx, y: i.y + drag.dy } : i])), [shown, drag]);
  const stopEditing = useCallback(() => setEditing(null), []);
  const oneAt = one ? place.get(one.id)! : null;
  const colorable = chosen.length > 0 && chosen.every((i) => i.kind !== "text" && i.kind !== "image");
  const writable = chosen.length > 0 && chosen.every((i) => i.kind === "note" || i.kind === "text");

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
        const at = world(local(e));
        if (e.dataTransfer.files.length) return void addFiles([...e.dataTransfer.files], at);
        const text = (e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain")).trim();
        if (text && !addLink(text.split("\n")[0], at)) addItems([newItem("note", at.x, at.y, topZ(), { text: text.slice(0, 20_000) })]);
      }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {shown.map((i) => {
          const d = drag?.ids.has(i.id);
          return <Card key={i.id} item={i} dx={d ? drag!.dx : 0} dy={d ? drag!.dy : 0} selected={sel.has(i.id)} editing={editing === i.id} target={wire?.over === i.id} db={db} drive={drive} onPatch={patch} onDone={stopEditing} />;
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
                <line {...p} stroke={selLine === l.id ? "var(--accent)" : "var(--ink-3)"} strokeWidth={2} markerEnd="url(#bd-head)" />
              </g>
            );
          })}
          {wire && <line x1={wire.from.x + wire.from.w} y1={wire.from.y + wire.from.h / 2} x2={wire.to.x} y2={wire.to.y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 6" markerEnd="url(#bd-head)" />}
        </svg>
        {oneAt && !editing && !drag && (
          <>
            <Handle name="size" label="Resize" x={oneAt.x + oneAt.w} y={oneAt.y + oneAt.h} k={view.k} />
            <Handle name="link" label="Drag to another card to connect" x={oneAt.x + oneAt.w} y={oneAt.y + oneAt.h / 2} k={view.k} />
          </>
        )}
      </div>
      {marquee && <div className="pointer-events-none absolute rounded-[8px] border border-accent bg-accent/10" style={{ left: marquee.x, top: marquee.y, width: marquee.w, height: marquee.h }} />}
      {ghost && (
        <div className="bd pointer-events-none absolute z-10 grid h-16 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[18px] text-sm text-ink opacity-90" style={{ left: ghost.at.x, top: ghost.at.y }}>
          {ADD.find((a) => a.kind === ghost.kind)!.label}
        </div>
      )}
      {!board.items.length && !dropping && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-8 text-center">
          <div>
            <p className="text-xl font-semibold text-ink">Your board is empty</p>
            <p className="mx-auto mt-2 max-w-xs text-[15px] leading-6 text-ink-2">Tap a button below to add something, or double-tap anywhere to write a note.</p>
          </div>
        </div>
      )}
      {dropping && <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-[28px] border-2 border-dashed border-accent bg-accent/8 text-lg font-semibold text-ink">Drop to add</div>}

      {/* Top */}
      <div data-chrome className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] [&>*]:pointer-events-auto">
        <div className="glass flex h-12 min-w-0 items-center rounded-[18px] pe-3 ps-1">
          <Tool label="Back to boards" onClick={() => void save().then(onBack)}>
            <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />
          </Tool>
          <input
            aria-label="Board name"
            data-testid="board-name"
            value={board.name}
            maxLength={120}
            onChange={(e) => put({ ...cur.current, name: e.target.value, u: Date.now() })}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="w-[min(34vw,16rem)] min-w-0 truncate rounded-[10px] bg-transparent px-1 text-[15px] font-semibold text-ink outline-none"
          />
        </div>
        <div className="flex gap-2">
          <div className="hidden sm:flex">{status}</div>
          <div className="glass flex h-12 items-center rounded-[18px] px-1">
            <Tool label="Undo" disabled={!hist.back.length} onClick={() => step("back")}>
              <Undo2 className="h-[18px] w-[18px]" />
            </Tool>
            <Tool label="Redo" disabled={!hist.next.length} onClick={() => step("next")}>
              <Redo2 className="h-[18px] w-[18px]" />
            </Tool>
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
        <Tool label="Show everything" onClick={() => show(cur.current.items)}>
          <Maximize className="h-4 w-4" />
        </Tool>
      </div>

      {/* Bottom: add things, or change what is selected */}
      <div data-chrome className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {(chosen.length > 0 || selLine) && !editing ? (
          <div role="toolbar" aria-label="Selected" data-testid="board-selection" className="glass pointer-events-auto flex h-16 max-w-full items-center gap-0.5 overflow-x-auto rounded-[24px] px-2 [scrollbar-width:none]">
            {colorable && (
              <button type="button" aria-label="Colour" aria-expanded={hues} onClick={() => setHues(!hues)} className="grid h-12 w-11 shrink-0 place-items-center md:hidden">
                <span className={cn(`bd bd-${chosen[0].color ?? "plain"} h-6 w-6 rounded-full`, (chosen[0].color ?? "plain") === "plain" ? "!border-line-strong" : "!bg-[var(--h)]", hues && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} />
              </button>
            )}
            {colorable &&
              COLORS.map((c) => (
                <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={(chosen[0].color ?? "plain") === c} onClick={() => (change({ color: c }), setHues(false))} className={cn("h-11 w-9 shrink-0 place-items-center md:grid", hues ? "grid" : "hidden")}>
                  <span className={cn(`bd bd-${c} h-6 w-6 rounded-full`, c === "plain" ? "!border-line-strong" : "!bg-[var(--h)]", (chosen[0].color ?? "plain") === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} />
                </button>
              ))}
            {colorable && <Split />}
            <div className={cn("items-center gap-0.5 md:flex", hues && colorable ? "hidden" : "flex")}>
            {writable && (
              <>
                <Tool label="Text size" big onClick={() => change({ size: (((chosen[0].size ?? 1) % 3) + 1) as 1 | 2 | 3 })}>
                  <ALargeSmall className="h-5 w-5" />
                </Tool>
                <Tool label="Bold" big pressed={chosen[0].bold} onClick={() => change({ bold: !chosen[0].bold })}>
                  <Bold className="h-[18px] w-[18px]" />
                </Tool>
              </>
            )}
            {one && (one.file || one.url) && (
              <Tool label={one.kind === "file" ? "Open or download" : "Open"} big onClick={() => void open(one)}>
                {one.kind === "file" ? <Download className="h-[18px] w-[18px]" /> : <ExternalLink className="h-[18px] w-[18px]" />}
              </Tool>
            )}
            {chosen.length > 0 && chosen.every((i) => i.kind === "todo" || i.kind === "table") && (
              <Tool label="Download as Excel" big onClick={() => excel(chosen)}>
                <SheetIcon className="h-[18px] w-[18px]" />
              </Tool>
            )}
            {chosen.length > 0 && (
              <>
                <Tool label="AI" big onClick={() => setPanel("ai")}>
                  <Sparkles className="h-[18px] w-[18px] text-accent" />
                </Tool>
                <Tool label="Duplicate" big onClick={duplicate}>
                  <Copy className="h-[18px] w-[18px]" />
                </Tool>
                {chosen.every((i) => i.kind !== "group") && (
                  <Tool label="Bring to front" big className="max-md:hidden" onClick={front}>
                    <ArrowUpToLine className="h-[18px] w-[18px]" />
                  </Tool>
                )}
              </>
            )}
            <Tool label="Delete" big onClick={remove}>
              <Trash2 className="h-[18px] w-[18px] text-danger" />
            </Tool>
            </div>
          </div>
        ) : editing ? null : (
          <div role="toolbar" aria-label="Add to board" data-testid="board-tools" className="glass pointer-events-auto flex h-[68px] items-center gap-0.5 rounded-[24px] px-2">
            {ADD.map(({ kind, label, icon: Icon, main }) => (
              <button key={kind} type="button" data-testid={`add-${kind}`} onPointerDown={toolDown(kind)} onClick={() => add(kind)} className={cn("h-14 w-[60px] touch-none flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] font-medium text-ink transition-colors hover:bg-surface-2", main ? "flex" : "hidden md:flex")}>
                <Icon className="h-5 w-5" strokeWidth={1.75} /> {label}
              </button>
            ))}
            <button type="button" data-testid="add-more" onClick={() => setPanel("more")} className="flex h-14 w-[60px] flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] font-medium text-ink hover:bg-surface-2 md:hidden">
              <Plus className="h-5 w-5" strokeWidth={1.75} /> More
            </button>
            <button type="button" data-testid="board-ai" onClick={() => setPanel("ai")} className="flex h-14 w-[60px] flex-col items-center justify-center gap-1 rounded-[18px] bg-accent/10 text-[11px] font-medium text-accent">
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
            void addFiles([...(e.target.files ?? [])], pickAt.current);
            e.target.value = "";
          }}
        />
        <Sheet open={panel === "more"} onClose={() => setPanel(null)} title="Add to board">
          <h2 className="text-lg font-semibold text-ink">Add to your board</h2>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {ADD.filter((a) => !a.main).map(({ kind, label, icon: Icon }) => (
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
            <Row icon={Maximize} label="Show everything" onClick={() => (setPanel(null), show(cur.current.items))} />
            <Row icon={FolderOpen} label="Add from My files" onClick={() => setPanel("mine")} />
            <Row icon={ImageDown} label="Save as a picture" onClick={() => (setPanel(null), void boardPicture(cur.current, db).then((b) => saveBlob(b, `${fileName(board.name)}.png`), (e: Error) => toast.error(e.message)))} />
            <Row icon={SheetIcon} label="Download lists and tables as Excel" onClick={() => (setPanel(null), excel(cur.current.items))} />
          </div>
          <p className="mt-4 text-[13px] leading-5 text-ink-2">Drag a card to move it. Drag the dot on its side to another card to connect them. Pinch to zoom, or hold Ctrl and scroll. Hold Shift and drag to select several.</p>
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
        <AiPanel open={panel === "ai"} onClose={() => setPanel(null)} board={board} selected={chosen} onAdd={(list) => (addItems(list), show(list))} />
      </div>
    </div>
  );
}

const fileName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "Board";
const centre = (el: HTMLElement): Pt => ({ x: el.clientWidth / 2, y: el.clientHeight / 2 });
/** The chosen cards plus everything inside chosen groups. */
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
