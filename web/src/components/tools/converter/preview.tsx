"use client";
import { MoveHorizontal } from "lucide-react";
import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { cn } from "@/lib/utils/cn";
import { formatBytes } from "@/lib/utils/format";
import { cropPixels, maxBox, type CropSpec } from "./edit";

export interface PreviewData {
  /** Original (as uploaded). */
  before: string;
  /** Upright original (rotation/flip applied), used under the crop box. */
  oriented: string;
  after: string;
  /** Full-size dimensions. */
  srcW: number;
  srcH: number;
  /** Upright full size. */
  orientW: number;
  orientH: number;
  outW: number;
  outH: number;
  beforeBytes: number;
  /** Estimated output size (bytes) or null when it can't be guessed. */
  estimate: number | null;
}

/** Live before/after for the first file, with a draggable crop box. */
export function LivePreview({ data, busy, crop, cropping, onCrop }: { data: PreviewData | null; busy: boolean; crop: CropSpec; cropping: boolean; onCrop: (c: CropSpec) => void }) {
  if (!data) {
    return (
      <div className="grid aspect-[4/3] place-items-center rounded-[18px] border border-dashed border-line bg-surface-2 p-6 text-center text-sm text-ink-3">
        {busy ? "Getting the preview ready…" : "Your first image shows up here with every edit applied, live."}
      </div>
    );
  }
  const sameShape = Math.abs(data.srcW / data.srcH - data.outW / data.outH) < 0.01;
  return (
    <div className="space-y-2" data-testid="converter-preview">
      {cropping && crop.mode !== "none" ? (
        <CropEditor src={data.oriented} w={data.orientW} h={data.orientH} crop={crop} onCrop={onCrop} />
      ) : sameShape ? (
        <Compare before={data.before} after={data.after} ratio={data.srcW / data.srcH} busy={busy} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Panel src={data.before} label="Before" />
          <Panel src={data.after} label="After" busy={busy} />
        </div>
      )}
      <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-ink-2">
        <span>
          Before · {data.srcW}×{data.srcH} · {formatBytes(data.beforeBytes)}
        </span>
        <span className="font-semibold text-ink">
          After · {data.outW}×{data.outH}
          {data.estimate !== null ? ` · ≈ ${formatBytes(data.estimate)}` : ""}
        </span>
      </p>
    </div>
  );
}

function Panel({ src, label, busy }: { src: string; label: string; busy?: boolean }) {
  return (
    <figure className="relative grid aspect-square place-items-center overflow-hidden rounded-[18px] border border-line bg-surface-2 p-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
      <img src={src} alt={label} className={cn("max-h-full max-w-full rounded-lg object-contain", busy && "opacity-60")} />
      <figcaption className="absolute start-2 top-2 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-semibold text-ink">{label}</figcaption>
    </figure>
  );
}

function Compare({ before, after, ratio, busy }: { before: string; after: string; ratio: number; busy: boolean }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative overflow-hidden rounded-[18px] border border-line bg-surface-2" style={{ aspectRatio: String(Math.max(0.4, Math.min(2.5, ratio))) }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
      <img src={before} alt="Before" className="absolute inset-0 h-full w-full object-contain" />
      {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
      <img src={after} alt="After" className={cn("absolute inset-0 h-full w-full object-contain", busy && "opacity-70")} style={{ clipPath: `inset(0 0 0 ${pos}%)` }} />
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-surface shadow" style={{ left: `${pos}%` }}>
        <span className="absolute top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink shadow">
          <MoveHorizontal className="h-4 w-4" />
        </span>
      </div>
      <span className="absolute start-2 top-2 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-semibold text-ink">Before</span>
      <span className="absolute end-2 top-2 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-semibold text-ink">After</span>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Compare before and after"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

type Drag = { kind: "move" | "nw" | "ne" | "sw" | "se"; x0: number; y0: number; rect: { x: number; y: number; w: number; h: number } };

function CropEditor({ src, w, h, crop, onCrop }: { src: string; w: number; h: number; crop: CropSpec; onCrop: (c: CropSpec) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const r = cropPixels(w, h, crop);

  const toImg = (e: ReactPointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * w, y: ((e.clientY - b.top) / b.height) * h };
  };

  const start = (e: ReactPointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    box.current?.setPointerCapture(e.pointerId);
    const p = toImg(e);
    drag.current = { kind: (e.currentTarget.dataset.kind ?? "move") as Drag["kind"], x0: p.x, y0: p.y, rect: r };
  };

  // Arrow keys nudge the box (Shift = bigger steps).
  const nudge = (e: ReactKeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    if (crop.mode === "ratio") onCrop({ ...crop, cx: Math.max(0, Math.min(1, crop.cx + dx)), cy: Math.max(0, Math.min(1, crop.cy + dy)) });
    else if (crop.mode === "free") onCrop({ ...crop, x: Math.max(0, Math.min(1 - crop.w, crop.x + dx)), y: Math.max(0, Math.min(1 - crop.h, crop.y + dy)) });
  };

  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toImg(e);
    const clampX = (v: number) => Math.max(0, Math.min(w, v));
    const clampY = (v: number) => Math.max(0, Math.min(h, v));
    if (d.kind === "move") {
      const nx = Math.max(0, Math.min(w - d.rect.w, d.rect.x + p.x - d.x0));
      const ny = Math.max(0, Math.min(h - d.rect.h, d.rect.y + p.y - d.y0));
      if (crop.mode === "ratio") onCrop({ ...crop, cx: (nx + d.rect.w / 2) / w, cy: (ny + d.rect.h / 2) / h });
      else if (crop.mode === "free") onCrop({ ...crop, x: nx / w, y: ny / h });
      return;
    }
    // Resize from a corner; the opposite corner stays put.
    const ax = d.kind.includes("w") ? d.rect.x + d.rect.w : d.rect.x;
    const ay = d.kind.includes("n") ? d.rect.y + d.rect.h : d.rect.y;
    const px = clampX(p.x);
    const py = clampY(p.y);
    if (crop.mode === "free") {
      const x = Math.min(ax, px);
      const y = Math.min(ay, py);
      const cw = Math.max(w * 0.03, Math.abs(px - ax));
      const ch = Math.max(h * 0.03, Math.abs(py - ay));
      onCrop({ mode: "free", x: x / w, y: y / h, w: cw / w, h: ch / h });
    } else if (crop.mode === "ratio") {
      const mb = maxBox(w, h, crop.ratio);
      const bw = Math.max(Math.abs(px - ax), Math.abs(py - ay) * crop.ratio);
      const k = Math.max(0.05, Math.min(1, bw / mb.w));
      const fw = mb.w * k;
      const fh = mb.h * k;
      const cx = px < ax ? ax - fw / 2 : ax + fw / 2;
      const cy = py < ay ? ay - fh / 2 : ay + fh / 2;
      onCrop({ ...crop, k, cx: cx / w, cy: cy / h });
    }
  };

  const end = () => (drag.current = null);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const corner = "absolute h-5 w-5 rounded-full border-2 border-surface bg-accent shadow touch-none";

  return (
    <div className="rounded-[18px] border border-line bg-surface-2 p-3">
      <div ref={box} className="relative mx-auto w-full touch-none select-none" style={{ aspectRatio: `${w} / ${h}`, maxHeight: 480, maxWidth: `${(480 * w) / h}px` }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
        <img src={src} alt="Crop preview" className="absolute inset-0 h-full w-full rounded-lg" draggable={false} />
        <div
          role="slider"
          tabIndex={0}
          aria-label="Crop area. Drag to move, or use the arrow keys"
          aria-valuenow={Math.round((r.w / w) * 100)}
          data-kind="move"
          onPointerDown={start}
          onKeyDown={nudge}
          className="absolute cursor-move rounded-sm outline outline-2 outline-surface"
          style={{ left: pct(r.x, w), top: pct(r.y, h), width: pct(r.w, w), height: pct(r.h, h), boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.45)" }}
        >
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="border border-surface/30" />
            ))}
          </div>
          <span data-kind="nw" onPointerDown={start} className={cn(corner, "-left-2.5 -top-2.5 cursor-nwse-resize")} />
          <span data-kind="ne" onPointerDown={start} className={cn(corner, "-right-2.5 -top-2.5 cursor-nesw-resize")} />
          <span data-kind="sw" onPointerDown={start} className={cn(corner, "-bottom-2.5 -left-2.5 cursor-nesw-resize")} />
          <span data-kind="se" onPointerDown={start} className={cn(corner, "-bottom-2.5 -right-2.5 cursor-nwse-resize")} />
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-ink-2">
        Crop · {r.w}×{r.h} px
      </p>
    </div>
  );
}
