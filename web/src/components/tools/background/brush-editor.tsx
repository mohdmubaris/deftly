"use client";
import { Eraser, Hand, Paintbrush, Redo2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { CHECKER_STYLE, type Bitmap } from "./canvas";
import { Chip } from "./controls";
import { adjustedAlpha } from "./cutout";
import { pixelsOf, type Matte } from "./engines";
import { applyEditValue, EditHistory, paintLine, unionRect, type EdgeSettings, type Rect } from "./matte";

type Tool = "erase" | "restore" | "pan";

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

/**
 * Manual refine brush: erase / restore with size and hardness, pinch or wheel to zoom, drag with two
 * fingers (or the hand tool) to pan, undo / redo. Edits live in an Int8 layer on top of the matte.
 */
export function BrushEditor({
  original,
  srcUrl,
  matte,
  edges,
  initial,
  onDone,
  onCancel,
}: {
  original: Bitmap;
  srcUrl: string;
  matte: Matte;
  edges: EdgeSettings;
  initial: Int8Array | null;
  onDone: (edit: Int8Array | null) => void;
  onCancel: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("erase");
  const [size, setSize] = useState(40);
  const [hardness, setHardness] = useState(0.6);
  const [view, setView] = useState({ z: 1, x: 0, y: 0 });
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [version, setVersion] = useState(0);
  const [can, setCan] = useState({ undo: false, redo: false });

  const edit = useRef<Int8Array>(initial ? initial.slice() : new Int8Array(matte.w * matte.h));
  const history = useRef(new EditHistory(20));
  const rgba = useMemo(() => pixelsOf(original, { w: matte.w, h: matte.h }), [original, matte]);
  const adj = useMemo(() => adjustedAlpha(matte, edges), [matte, edges]);
  const image = useRef<ImageData | null>(null);

  const paint = useCallback(
    (r: Rect | null) => {
      const c = canvasRef.current;
      const img = image.current;
      if (!c || !img) return;
      const box = r ?? { x: 0, y: 0, w: matte.w, h: matte.h };
      const d = img.data;
      const e = edit.current;
      for (let y = box.y; y < box.y + box.h; y++) {
        for (let x = box.x; x < box.x + box.w; x++) {
          const i = y * matte.w + x;
          d[i * 4 + 3] = Math.round(applyEditValue(adj[i], e[i]) * 255);
        }
      }
      c.getContext("2d")?.putImageData(img, 0, 0, box.x, box.y, box.w, box.h);
    },
    [adj, matte],
  );

  useEffect(() => {
    const img = new ImageData(matte.w, matte.h);
    img.data.set(rgba);
    image.current = img;
    paint(null);
  }, [rgba, matte, paint]);

  // ───── pointer handling ─────
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const stroke = useRef<{ last: { x: number; y: number }; dirty: Rect | null } | null>(null);
  const pinch = useRef<{ dist: number; mid: { x: number; y: number }; view: typeof view } | null>(null);
  const panStart = useRef<{ x: number; y: number; view: typeof view } | null>(null);

  const toMatte = (clientX: number, clientY: number) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * matte.w, y: ((clientY - r.top) / r.height) * matte.h, scale: matte.w / r.width };
  };
  const toBox = (clientX: number, clientY: number) => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };
  const clampView = (v: typeof view) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return v;
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.z));
    return { z, x: Math.min(0, Math.max(r.width - r.width * z, v.x)), y: Math.min(0, Math.max(r.height - r.height * z, v.y)) };
  };
  const zoomAt = (factor: number, at: { x: number; y: number }) =>
    setView((v) => {
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.z * factor));
      return clampView({ z, x: at.x - (at.x - v.x) * (z / v.z), y: at.y - (at.y - v.y) * (z / v.z) });
    });

  const dab = (clientX: number, clientY: number) => {
    const s = stroke.current;
    if (!s || tool === "pan") return;
    const p = toMatte(clientX, clientY);
    const radius = (size / 2) * p.scale;
    const r = paintLine(edit.current, matte.w, matte.h, s.last.x, s.last.y, p.x, p.y, radius, hardness, tool);
    s.last = { x: p.x, y: p.y };
    s.dirty = unionRect(s.dirty, r);
    paint(r);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      // Second finger: cancel the stroke that just started and pinch instead.
      if (stroke.current) {
        const prev = history.current.undo(edit.current);
        if (prev) {
          edit.current = prev;
          paint(null);
        }
        stroke.current = null;
      }
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: toBox((a.x + b.x) / 2, (a.y + b.y) / 2), view };
      return;
    }
    if (tool === "pan" || e.button === 1) {
      panStart.current = { x: e.clientX, y: e.clientY, view };
      return;
    }
    history.current.push(edit.current);
    const p = toMatte(e.clientX, e.clientY);
    stroke.current = { last: { x: p.x, y: p.y }, dirty: null };
    dab(e.clientX, e.clientY);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    setCursor(toBox(e.clientX, e.clientY));
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const p = pinch.current;
      const mid = toBox((a.x + b.x) / 2, (a.y + b.y) / 2);
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, p.view.z * (Math.hypot(a.x - b.x, a.y - b.y) / (p.dist || 1))));
      setView(clampView({ z, x: mid.x - (p.mid.x - p.view.x) * (z / p.view.z), y: mid.y - (p.mid.y - p.view.y) * (z / p.view.z) }));
      return;
    }
    if (panStart.current) {
      const s = panStart.current;
      setView(clampView({ z: s.view.z, x: s.view.x + e.clientX - s.x, y: s.view.y + e.clientY - s.y }));
      return;
    }
    dab(e.clientX, e.clientY);
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      panStart.current = null;
      if (stroke.current) {
        stroke.current = null;
        haptic("tick");
        setVersion((v) => v + 1);
      }
    }
  };

  // Wheel zoom needs a non-passive listener so the page (and browser zoom) don't move too.
  const zoomRef = useRef(zoomAt);
  useEffect(() => {
    zoomRef.current = zoomAt;
  });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomRef.current(e.deltaY < 0 ? 1.15 : 1 / 1.15, { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const undo = useCallback(() => {
    const prev = history.current.undo(edit.current);
    if (!prev) return;
    edit.current = prev;
    paint(null);
    haptic("tick");
    setVersion((v) => v + 1);
  }, [paint]);
  const redo = useCallback(() => {
    const next = history.current.redo(edit.current);
    if (!next) return;
    edit.current = next;
    paint(null);
    haptic("tick");
    setVersion((v) => v + 1);
  }, [paint]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  // Undo/redo availability follows the stroke history (kept in a ref so painting stays fast).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirrors the ref-held history after each change
    setCan({ undo: history.current.canUndo, redo: history.current.canRedo });
  }, [version]);

  const ratio = matte.w / matte.h;
  const finish = () => onDone(edit.current.some((v) => v !== 0) ? edit.current.slice() : null);

  return (
    <div className="space-y-3" data-testid="bg-brush">
      <div
        ref={boxRef}
        className={cn("relative mx-auto touch-none select-none overflow-hidden rounded-[28px] border border-line", tool === "pan" ? "cursor-grab" : "cursor-none")}
        style={{ aspectRatio: `${ratio}`, width: `min(100%, calc(60vh * ${ratio.toFixed(4)}))`, ...CHECKER_STYLE }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => setCursor(null)}
      >
        <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={srcUrl} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full opacity-25" />
          <canvas ref={canvasRef} width={matte.w} height={matte.h} className="absolute inset-0 h-full w-full" aria-label="Cut-out being refined" />
        </div>
        {cursor && tool !== "pan" && (
          <span
            aria-hidden
            className={cn("pointer-events-none absolute rounded-full border-2", tool === "erase" ? "border-danger" : "border-success")}
            style={{ left: cursor.x - size / 2, top: cursor.y - size / 2, width: size, height: size }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Refine brush">
        <Chip active={tool === "erase"} onClick={() => setTool("erase")} testId="bg-brush-erase">
          <Eraser className="h-4 w-4" /> Erase
        </Chip>
        <Chip active={tool === "restore"} onClick={() => setTool("restore")} testId="bg-brush-restore">
          <Paintbrush className="h-4 w-4" /> Restore
        </Chip>
        <Chip active={tool === "pan"} onClick={() => setTool("pan")} label="Move around" testId="bg-brush-pan">
          <Hand className="h-4 w-4" />
        </Chip>
        <span className="mx-1 h-6 w-px bg-line" aria-hidden />
        <Button size="sm" variant="ghost" onClick={undo} disabled={!can.undo} aria-label="Undo">
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button size="sm" variant="ghost" onClick={redo} disabled={!can.redo} aria-label="Redo">
          <Redo2 className="h-4 w-4" />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => zoomAt(1 / 1.5, { x: 0, y: 0 })} disabled={view.z <= MIN_ZOOM} aria-label="Zoom out">
          <ZoomOut className="h-4 w-4" />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => zoomAt(1.5, { x: 0, y: 0 })} disabled={view.z >= MAX_ZOOM} aria-label="Zoom in">
          <ZoomIn className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Brush size" value={size} min={6} max={160} onChange={setSize} format={(v) => `${v} px`} />
        <Slider label="Hardness" value={Math.round(hardness * 100)} min={0} max={100} onChange={(v) => setHardness(v / 100)} format={(v) => `${v}%`} />
      </div>
      <p className="text-xs text-ink-3">Pinch or scroll to zoom. Two fingers (or the hand) to move around. Ctrl + Z to undo.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={finish} data-testid="bg-brush-done">
          Done
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/** Labelled range input used across the editor. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  testId?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center justify-between text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="tabular-nums text-ink-3">{format ? format(value) : value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        data-testid={testId}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-line accent-[var(--accent)]"
      />
    </label>
  );
}
