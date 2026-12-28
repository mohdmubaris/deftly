"use client";
import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { cn } from "@/lib/utils/cn";
import { measureTextBox, pageRot, renderToCanvas, TEXT_FONT, textLineHeight, textPad, type PageInfo, type Source } from "./engine";
import { baseToDisplay, displaySize, displayToBase, isMostlyRtl, rotateVec, screenToBase, shapePath, smoothStroke, strokeToPath, svgBaseTransform, type Pt, type ShapeKind } from "./logic";
import { annotBounds, hitTest, type Annot, type PageRef, type TextAnnot, type Tool } from "./model";

export interface ToolOptions {
  color: string;
  width: number;
  textSize: number;
}

export interface PageHandlers {
  /** Commit a finished annotation. */
  onAdd: (pageId: string, a: Annot) => void;
  /** Select (or clear) an annotation. */
  onSelect: (sel: { pageId: string; id: string } | null) => void;
  /** Gesture on an existing annotation: start / live delta / end. */
  onGestureStart: () => void;
  onGestureMove: (pageId: string, id: string, kind: "move" | "resize", dx: number, dy: number) => void;
  onGestureEnd: () => void;
  /** Start typing a new text box at a base-space top-left point. */
  onNewText: (pageId: string, topLeft: Pt) => void;
  onEditText: (pageId: string, id: string) => void;
  onVisible: (pageId: string) => void;
}

const SHAPES: Partial<Record<Tool, ShapeKind>> = { rect: "rect", ellipse: "ellipse", arrow: "arrow", line: "line" };
const newId = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** One page: lazily rendered canvas + the editable annotation layer on top. */
export const PageView = memo(function PageView({
  pageRef,
  src,
  zoom,
  annots,
  tool,
  opts,
  selectedId,
  hits,
  activeHit,
  editing,
  scroller,
  handlers,
  number,
  children,
}: {
  children?: React.ReactNode;
  pageRef: PageRef;
  src: Source;
  zoom: number;
  annots: Annot[];
  tool: Tool;
  opts: ToolOptions;
  selectedId: string | null;
  hits: { x: number; y: number; w: number; h: number }[];
  activeHit: { x: number; y: number; w: number; h: number } | null;
  editing: TextAnnot | null;
  scroller: RefObject<HTMLDivElement | null>;
  handlers: PageHandlers;
  number: number;
}) {
  const info: PageInfo = src.pages[pageRef.index];
  const rot = pageRot(info, pageRef);
  const disp = displaySize(info.w, info.h, rot);
  const cssW = disp.w * zoom;
  const cssH = disp.h * zoom;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState(false);
  const [draft, setDraft] = useState<Annot | null>(null);
  const drag = useRef<{ mode: "draw" | "move" | "resize"; start: Pt; last: Pt; id?: string } | null>(null);

  // Visible pages only: render near the viewport, free memory far away.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          setVisible(e.isIntersecting);
          if (e.isIntersecting && e.intersectionRatio > 0.35) handlers.onVisible(pageRef.id);
        }
      },
      { root: scroller.current, rootMargin: "900px 0px", threshold: [0, 0.35] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [scroller, handlers, pageRef.id]);

  useEffect(() => {
    if (!visible) {
      const c = canvas.current;
      if (c) c.width = c.height = 0;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- release the bitmap when scrolled far away
      setRendered(false);
      return;
    }
    let job: ReturnType<typeof renderToCanvas> | null = null;
    const t = window.setTimeout(() => {
      job = renderToCanvas(src, pageRef.index, rot, cssW);
      job.promise
        .then((off) => {
          const c = canvas.current;
          if (!off || !c) return;
          c.width = off.width;
          c.height = off.height;
          c.getContext("2d")?.drawImage(off, 0, 0);
          off.width = off.height = 0;
          setRendered(true);
        })
        .catch(() => undefined);
    }, rendered ? 160 : 0);
    return () => {
      window.clearTimeout(t);
      job?.cancel();
    };
    // `rendered` only picks the debounce; re-rendering on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, src, pageRef.index, rot, cssW]);

  const toBase = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return screenToBase({ x: e.clientX, y: e.clientY }, r, zoom, info.w, info.h, rot);
  };

  const interactive = tool !== "hand";
  const drawTool = tool === "pen" || tool === "highlighter" || !!SHAPES[tool] || tool === "whiteout" || tool === "redact";

  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!interactive || e.button > 0) return;
    const p = toBase(e);
    const target = (e.target as Element).closest("[data-handle]");
    if (tool === "select" || tool === "image" || tool === "sign" || tool === "date") {
      if (target && selectedId) {
        drag.current = { mode: "resize", start: p, last: p, id: selectedId };
        handlers.onGestureStart();
      } else {
        const hit = hitTest(annots, p);
        handlers.onSelect(hit ? { pageId: pageRef.id, id: hit.id } : null);
        if (!hit) return;
        drag.current = { mode: "move", start: p, last: p, id: hit.id };
        handlers.onGestureStart();
      }
    } else if (tool === "text") {
      const hit = hitTest(annots, p);
      if (hit?.kind === "text") handlers.onEditText(pageRef.id, hit.id);
      else handlers.onNewText(pageRef.id, p);
      e.preventDefault();
      return;
    } else if (drawTool) {
      drag.current = { mode: "draw", start: p, last: p };
      const id = newId();
      if (tool === "pen" || tool === "highlighter") {
        setDraft({ id, kind: "ink", points: [p], color: opts.color, width: tool === "highlighter" ? Math.max(10, opts.width * 4) : opts.width, highlight: tool === "highlighter" });
      } else if (tool === "whiteout" || tool === "redact") setDraft({ id, kind: tool, a: p, b: p });
      else setDraft({ id, kind: "shape", shape: SHAPES[tool]!, a: p, b: p, color: opts.color, width: opts.width });
    } else return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    e.preventDefault();
  };

  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === "draw") {
      const evs = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
      const pts = (evs.length ? evs : [e.nativeEvent]).map(toBase);
      setDraft((cur) => {
        if (!cur) return cur;
        if (cur.kind === "ink") return { ...cur, points: [...cur.points, ...pts] };
        if (cur.kind === "shape" || cur.kind === "whiteout" || cur.kind === "redact") {
          let b = pts[pts.length - 1];
          if (e.shiftKey && cur.kind === "shape" && (cur.shape === "line" || cur.shape === "arrow")) {
            // Snap to 45°.
            const ang = Math.round(Math.atan2(b.y - cur.a.y, b.x - cur.a.x) / (Math.PI / 4)) * (Math.PI / 4);
            const len = Math.hypot(b.x - cur.a.x, b.y - cur.a.y);
            b = { x: cur.a.x + len * Math.cos(ang), y: cur.a.y + len * Math.sin(ang) };
          }
          return { ...cur, b };
        }
        return cur;
      });
      return;
    }
    const p = toBase(e);
    handlers.onGestureMove(pageRef.id, d.id!, d.mode, p.x - d.last.x, p.y - d.last.y);
    d.last = p;
  };

  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.mode !== "draw") return handlers.onGestureEnd();
    const a = draft;
    setDraft(null);
    if (!a) return;
    if (a.kind === "ink") {
      handlers.onAdd(pageRef.id, { ...a, points: smoothStroke(a.points, a.highlight ? 0.35 : 0.5, 0.6 / zoom) });
    } else if (a.kind !== "text" && a.kind !== "image") {
      const tiny = Math.hypot(a.b.x - a.a.x, a.b.y - a.a.y) < 4;
      if (!tiny) handlers.onAdd(pageRef.id, a);
    }
  };

  const selected = selectedId ? annots.find((a) => a.id === selectedId) : null;
  const handle = selected ? handlePoint(selected) : null;
  const cursor = tool === "hand" ? undefined : tool === "select" ? "default" : tool === "text" ? "text" : "crosshair";

  return (
    <div
      ref={box}
      data-page-id={pageRef.id}
      data-testid="studio-page"
      className="relative mx-auto bg-white shadow-[0_1px_3px_rgb(0_0_0/0.12),0_8px_24px_-12px_rgb(0_0_0/0.25)] ring-1 ring-line"
      style={{ width: cssW, height: cssH }}
      aria-label={`Page ${number}`}
      role="group"
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />
      {!rendered && <div className="absolute inset-0 animate-pulse bg-surface-2" aria-hidden />}
      <svg
        className={cn("absolute inset-0 h-full w-full select-none", interactive ? "touch-none" : "pointer-events-none")}
        viewBox={`0 0 ${disp.w} ${disp.h}`}
        style={{ cursor }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={(e) => {
          const hit = hitTest(annots, toBase(e));
          if (hit?.kind === "text") handlers.onEditText(pageRef.id, hit.id);
        }}
      >
        <g transform={svgBaseTransform(info.w, info.h, rot)}>
          {hits.map((r, i) => (
            <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={1.5} className="fill-accent" opacity={r === activeHit ? 0.45 : 0.2} />
          ))}
          {annots.map((a) => (editing?.id === a.id ? null : <AnnotShape key={a.id} a={a} />))}
          {draft && <AnnotShape a={draft} />}
          {selected && (
            <>
              <SelectionOutline a={selected} zoom={zoom} />
              {handle && (
                <circle data-handle cx={handle.x} cy={handle.y} r={9 / zoom} className="fill-surface stroke-accent" strokeWidth={2.5 / zoom} style={{ cursor: "nwse-resize" }} />
              )}
            </>
          )}
        </g>
      </svg>
      {children}
    </div>
  );
});

/** Bottom-right corner (as the user sees the item) for the resize handle, in base space. */
function handlePoint(a: Annot): Pt | null {
  if (a.kind === "ink") return null;
  if (a.kind === "text" || a.kind === "image") {
    const v = rotateVec({ x: a.w / 2, y: a.h / 2 }, -a.rot);
    return { x: a.c.x + v.x, y: a.c.y + v.y };
  }
  return a.b;
}

function SelectionOutline({ a, zoom }: { a: Annot; zoom: number }) {
  const b = annotBounds(a);
  const pad = 3 / zoom;
  return (
    <rect
      x={b.x - pad}
      y={b.y - pad}
      width={b.w + 2 * pad}
      height={b.h + 2 * pad}
      fill="none"
      className="stroke-accent"
      strokeWidth={1.5 / zoom}
      strokeDasharray={`${5 / zoom} ${4 / zoom}`}
      pointerEvents="none"
    />
  );
}

/** Renders one annotation in base space (the same geometry the export uses). */
export function AnnotShape({ a }: { a: Annot }) {
  switch (a.kind) {
    case "ink":
      return (
        <path
          d={strokeToPath(a.points)}
          fill="none"
          stroke={a.color}
          strokeWidth={a.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={a.highlight ? 0.4 : 1}
          style={a.highlight ? { mixBlendMode: "multiply" } : undefined}
        />
      );
    case "shape":
      return <path d={shapePath(a.shape, a.a, a.b, a.width)} fill="none" stroke={a.color} strokeWidth={a.width} strokeLinecap="round" strokeLinejoin="round" />;
    case "whiteout":
    case "redact": {
      const x = Math.min(a.a.x, a.b.x);
      const y = Math.min(a.a.y, a.b.y);
      return (
        <rect
          x={x}
          y={y}
          width={Math.abs(a.b.x - a.a.x)}
          height={Math.abs(a.b.y - a.a.y)}
          fill={a.kind === "redact" ? "black" : "white"}
          stroke={a.kind === "whiteout" ? "rgb(0 0 0 / 0.08)" : undefined}
          strokeWidth={0.5}
        />
      );
    }
    case "image":
      return (
        <g transform={`translate(${a.c.x} ${a.c.y}) rotate(${-a.rot})`}>
          <image href={a.src} x={-a.w / 2} y={-a.h / 2} width={a.w} height={a.h} preserveAspectRatio="none" />
        </g>
      );
    case "text":
      return <TextShape a={a} />;
  }
}

function TextShape({ a }: { a: TextAnnot }) {
  const natural = measureTextBox(a.text, a.size, a.bold);
  const k = Math.min(a.w / natural.w, a.h / natural.h) || 1;
  const pad = textPad(a.size);
  const lh = textLineHeight(a.size);
  return (
    <g transform={`translate(${a.c.x} ${a.c.y}) rotate(${-a.rot}) scale(${k}) translate(${-natural.w / 2} ${-natural.h / 2})`}>
      <rect width={natural.w} height={natural.h} fill="transparent" />
      {a.text.split("\n").map((line, i) => {
        const rtl = isMostlyRtl(line);
        return (
          <text
            key={i}
            x={rtl ? natural.w - pad : pad}
            y={pad + i * lh + a.size * 1.02}
            fontSize={a.size}
            fontWeight={a.bold ? 700 : 400}
            fontFamily={TEXT_FONT}
            fill={a.color}
            direction={rtl ? "rtl" : "ltr"}
            style={{ whiteSpace: "pre" }}
          >
            {line}
          </text>
        );
      })}
    </g>
  );
}

/** Where (in the page element, CSS px) an upright item's top-left corner sits — for the inline text editor. */
export function textEditorBox(a: TextAnnot, info: PageInfo, rot: ReturnType<typeof pageRot>, zoom: number) {
  const c = baseToDisplay(a.c, info.w, info.h, rot);
  return { left: (c.x - a.w / 2) * zoom, top: (c.y - a.h / 2) * zoom, fontSize: a.size * zoom };
}

/** Centre (base space) for an upright item whose display top-left is `topLeftBase`. */
export function centreFromTopLeft(topLeftBase: Pt, w: number, h: number, info: PageInfo, rot: ReturnType<typeof pageRot>): Pt {
  const d = baseToDisplay(topLeftBase, info.w, info.h, rot);
  return displayToBase({ x: d.x + w / 2, y: d.y + h / 2 }, info.w, info.h, rot);
}
