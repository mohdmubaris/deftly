"use client";
import { ArrowLeftRight } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { CHECKER_STYLE } from "./canvas";

/**
 * Before/after comparison. Drag anywhere (mouse or touch) or use the arrow keys on the slider.
 * Always laid out left-to-right: photos aren't mirrored in RTL.
 */
export function CompareSlider({ before, after, width, height, checker }: { before: string; after: string; width: number; height: number; checker: boolean }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const moveTo = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    setPos(Math.round(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100))));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    moveTo(e.clientX);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) moveTo(e.clientX);
  };
  const onUp = () => {
    dragging.current = false;
  };

  return (
    <div
      ref={box}
      dir="ltr"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className="relative mx-auto cursor-ew-resize touch-pan-y select-none overflow-hidden rounded-[28px] border border-line"
      style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(60vh * ${(width / height).toFixed(4)}))`, ...(checker ? CHECKER_STYLE : {}) }}
      data-testid="bg-compare"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={after} alt="After: background removed" draggable={false} className="absolute inset-0 h-full w-full object-contain" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={before}
        alt="Before: original photo"
        draggable={false}
        className="absolute inset-0 h-full w-full object-contain"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      />
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Compare before and after"
        aria-valuetext={`${pos}% original`}
        data-testid="bg-compare-slider"
        className="peer sr-only"
      />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-surface shadow-[0_0_0_1px_var(--line)]" style={{ left: `${pos}%` }} />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-surface text-ink shadow-lg ring-accent/40 transition-shadow peer-focus-visible:ring-4"
        style={{ left: `${pos}%` }}
      >
        <ArrowLeftRight className="h-4 w-4" />
      </span>
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-surface/85 px-2.5 py-1 text-xs font-semibold text-ink">Before</span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-surface/85 px-2.5 py-1 text-xs font-semibold text-ink">After</span>
    </div>
  );
}
