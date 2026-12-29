"use client";
import { Check, Eraser, PenLine, Type } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { canvasToBlob } from "@/lib/client/files";
import { cn } from "@/lib/utils/cn";

export interface StampImage {
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

const INKS = [
  { id: "black", label: "Black ink", color: "#111114" },
  { id: "blue", label: "Blue ink", color: "#1a3fb8" },
  { id: "red", label: "Red ink", color: "#c8102e" },
] as const;

export const SCRIPT_FONTS = [
  { id: "brush", label: "Brush", stack: '"Brush Script MT", "Segoe Script", "Snell Roundhand", "Apple Chancery", cursive' },
  { id: "chancery", label: "Classic", stack: '"Lucida Handwriting", "Apple Chancery", "URW Chancery L", "Segoe Script", cursive' },
  { id: "casual", label: "Casual", stack: '"Bradley Hand", "Segoe Print", "Chalkboard SE", "Comic Sans MS", cursive' },
] as const;

/** Crops a canvas to its non-transparent pixels plus a little padding. */
export function trimCanvas(src: HTMLCanvasElement, pad = 10): HTMLCanvasElement | null {
  const ctx = src.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const { width: w, height: h } = src;
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const cw = Math.min(w, maxX + pad + 1) - x0;
  const ch = Math.min(h, maxY + pad + 1) - y0;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d")!.drawImage(src, x0, y0, cw, ch, 0, 0, cw, ch);
  return out;
}

export async function canvasToStamp(canvas: HTMLCanvasElement): Promise<StampImage> {
  const blob = await canvasToBlob(canvas, "image/png");
  return { blob, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height };
}

/** Renders a line of text (any script) to a trimmed transparent PNG. */
export async function textToStamp(text: string, font: string, color: string, px = 96): Promise<StampImage | null> {
  if (typeof document !== "undefined" && document.fonts?.load) await document.fonts.load(`${px}px ${font}`).catch(() => undefined);
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  ctx.font = `${px}px ${font}`;
  const width = Math.ceil(ctx.measureText(text).width) + px;
  c.width = Math.min(4000, Math.max(10, width));
  c.height = Math.ceil(px * 1.8);
  ctx.font = `${px}px ${font}`;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.direction = "inherit";
  ctx.fillText(text, px / 2, c.height / 2);
  const t = trimCanvas(c, Math.round(px / 10));
  return t ? canvasToStamp(t) : null;
}

const PAD_W = 1200;
const PAD_H = 420;

/** Draw (pointer: mouse, pen, finger) or type a signature. Calls onReady with a trimmed PNG. */
export function SignatureCreator({ onReady, current }: { onReady: (img: StampImage) => void; current: StampImage | null }) {
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [ink, setInk] = useState<(typeof INKS)[number]["id"]>("black");
  const [empty, setEmpty] = useState(true);
  const [typed, setTyped] = useState("");
  const [font, setFont] = useState<(typeof SCRIPT_FONTS)[number]["id"]>("brush");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const color = INKS.find((i) => i.id === ink)!.color;
  const fontStack = SCRIPT_FONTS.find((f) => f.id === font)!.stack;

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.width = PAD_W;
    c.height = PAD_H;
  }, [mode]);

  const pos = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PAD_W, y: ((e.clientY - r.top) / r.height) * PAD_H };
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }, pressure: number) => {
    const ctx = canvas.current!.getContext("2d")!;
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3 + 6 * (pressure > 0 && pressure !== 0.5 ? pressure : 0.55);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  };

  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    drawing.current = true;
    const p = pos(e);
    last.current = p;
    stroke(p, { x: p.x + 0.1, y: p.y + 0.1 }, e.pressure);
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !last.current) return;
    const events = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
    for (const ev of events.length ? events : [e.nativeEvent]) {
      const p = pos(ev);
      stroke(last.current, p, ev.pressure);
      last.current = p;
    }
  };
  const up = () => {
    if (drawing.current) setEmpty(false);
    drawing.current = false;
    last.current = null;
  };
  const clear = () => {
    const c = canvas.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
    setEmpty(true);
  };

  const useDrawn = async () => {
    const c = canvas.current;
    if (!c) return;
    const t = trimCanvas(c, 12);
    if (t) onReady(await canvasToStamp(t));
  };
  const useTyped = async () => {
    const img = await textToStamp(typed.trim(), fontStack, color);
    if (img) onReady(img);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div data-testid="sign-mode">
          <Segmented
            ariaLabel="How to sign"
            value={mode}
            onChange={setMode}
            options={[
              { value: "draw", label: "Draw", icon: <PenLine className="h-4 w-4" /> },
              { value: "type", label: "Type", icon: <Type className="h-4 w-4" /> },
            ]}
          />
        </div>
        <div className="flex items-center gap-2" role="radiogroup" aria-label="Ink colour">
          {INKS.map((i) => (
            <button
              key={i.id}
              type="button"
              role="radio"
              aria-checked={ink === i.id}
              aria-label={i.label}
              onClick={() => setInk(i.id)}
              className={cn("h-8 w-8 rounded-full border-2 transition", ink === i.id ? "scale-110 border-accent" : "border-line")}
              style={{ background: i.color }}
            />
          ))}
        </div>
      </div>

      {mode === "draw" ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-[18px] border border-line bg-white">
            <canvas
              ref={canvas}
              data-testid="sign-pad"
              aria-label="Signature pad. Draw your signature with a mouse, pen or finger."
              role="img"
              className="block aspect-[1200/420] w-full cursor-crosshair touch-none"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onPointerLeave={up}
            />
            <div aria-hidden className="pointer-events-none absolute inset-x-6 bottom-[22%] border-b border-dashed border-black/20" />
            {empty && <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-black/35">Sign here</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={useDrawn} disabled={empty} data-testid="sign-use">
              <Check className="h-4 w-4" /> Use signature
            </Button>
            <Button variant="secondary" onClick={clear} disabled={empty}>
              <Eraser className="h-4 w-4" /> Clear
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type your name" aria-label="Your name" maxLength={60} data-testid="sign-typed-input" dir="auto" />
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Signature style">
            {SCRIPT_FONTS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={font === f.id}
                onClick={() => setFont(f.id)}
                className={cn(
                  "h-20 truncate rounded-[18px] border bg-white px-4 text-3xl text-black transition",
                  font === f.id ? "border-accent ring-4 ring-accent/15" : "border-line hover:border-accent/50",
                )}
                style={{ fontFamily: f.stack, color }}
                dir="auto"
              >
                {typed.trim() || "Your name"}
              </button>
            ))}
          </div>
          <Button onClick={useTyped} disabled={!typed.trim()} data-testid="sign-use-typed">
            <Check className="h-4 w-4" /> Use signature
          </Button>
        </div>
      )}

      {current && (
        <div className="flex items-center gap-3 rounded-[18px] border border-line bg-surface-2 p-3">
          <span className="text-sm text-ink-2">Current:</span>
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
          <img src={current.url} alt="Your signature" className="h-10 w-auto max-w-[60%] rounded bg-white object-contain p-1" />
        </div>
      )}
    </div>
  );
}
