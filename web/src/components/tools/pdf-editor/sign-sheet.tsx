"use client";
import { Check, Eraser, ImageUp, PenLine, Trash2, Type, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { toast } from "sonner";
import { SCRIPT_FONTS, textToStamp, trimCanvas } from "@/components/tools/scanner/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { canvasToBlob, loadImage } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import type { MadeImage } from "./engine";
import { smoothStroke, strokeToPath, type Pt } from "./logic";
import { Sheet } from "./sheet";

// ───────── Saved signatures: this device only (localStorage) ─────────

const KEY = "snapdeft.pdfStudio.signatures";
const MAX_SAVED = 6;
export interface SavedSignature {
  id: string;
  dataUrl: string;
  createdAt: number;
}

export function listSignatures(): SavedSignature[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((s): s is SavedSignature => typeof s?.id === "string" && typeof s?.dataUrl === "string" && s.dataUrl.startsWith("data:image/png")) : [];
  } catch {
    return [];
  }
}
function writeSignatures(list: SavedSignature[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SAVED)));
    return true;
  } catch {
    return false;
  }
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Couldn't read the image."));
    r.readAsDataURL(b);
  });

async function dataUrlToImage(dataUrl: string): Promise<MadeImage> {
  const blob = await (await fetch(dataUrl)).blob();
  const img = await loadImage(blob);
  const out = { blob, url: img.src, width: img.naturalWidth, height: img.naturalHeight };
  return out;
}

const INKS = [
  { id: "black", label: "Black ink", color: "#111114" },
  { id: "blue", label: "Blue ink", color: "#1a3fb8" },
  { id: "red", label: "Red ink", color: "#c8102e" },
] as const;

const PAD_W = 1200;
const PAD_H = 420;

type Mode = "draw" | "type" | "upload" | "saved";

/** Sign: draw (smoothed), type in a script style, upload a photo of a signature, or reuse a saved one. */
export function SignSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (img: MadeImage) => void }) {
  const [saved, setSaved] = useState<SavedSignature[]>([]);
  const [mode, setMode] = useState<Mode>("draw");
  const [ink, setInk] = useState<(typeof INKS)[number]["id"]>("black");
  const [remember, setRemember] = useState(true);
  const [typed, setTyped] = useState("");
  const [font, setFont] = useState<(typeof SCRIPT_FONTS)[number]["id"]>("brush");
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const live = useRef<Pt[] | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const color = INKS.find((i) => i.id === ink)!.color;

  useEffect(() => {
    if (!open) return;
    const list = listSignatures();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read device-only storage when the sheet opens
    setSaved(list);
    setMode(list.length ? "saved" : "draw");
  }, [open]);

  const redraw = useCallback(
    (all: Pt[][]) => {
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.strokeStyle = color;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const s of all) ctx.stroke(new Path2D(strokeToPath(smoothStroke(s, 0.55, 1.5))));
    },
    [color],
  );

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.width = PAD_W;
    c.height = PAD_H;
    redraw(strokes);
  }, [mode, open, strokes, redraw]);

  const pos = (e: { clientX: number; clientY: number }): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PAD_W, y: ((e.clientY - r.top) / r.height) * PAD_H };
  };
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    live.current = [pos(e)];
    redraw([...strokes, live.current]);
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!live.current) return;
    const evs = typeof e.nativeEvent.getCoalescedEvents === "function" ? e.nativeEvent.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e.nativeEvent]) live.current.push(pos(ev));
    redraw([...strokes, live.current]);
  };
  const up = () => {
    if (!live.current) return;
    const s = live.current;
    live.current = null;
    setStrokes((cur) => [...cur, s]);
  };

  const finish = async (img: MadeImage) => {
    if (remember) {
      const dataUrl = await blobToDataUrl(img.blob);
      const next = [{ id: `sig${Date.now().toString(36)}`, dataUrl, createdAt: Date.now() }, ...listSignatures().filter((s) => s.dataUrl !== dataUrl)];
      if (!writeSignatures(next)) toast.message("Couldn't remember this signature — your browser storage is full.");
    }
    haptic("success");
    onPick(img);
    onClose();
    setStrokes([]);
  };

  const applyDrawn = async () => {
    const c = canvas.current;
    if (!c) return;
    const t = trimCanvas(c, 12);
    if (!t) return;
    const blob = await canvasToBlob(t, "image/png");
    await finish({ blob, url: URL.createObjectURL(blob), width: t.width, height: t.height });
  };
  const applyTyped = async () => {
    const stack = SCRIPT_FONTS.find((f) => f.id === font)!.stack;
    const img = await textToStamp(typed.trim(), stack, color, 110);
    if (img) await finish(img);
  };
  const applyUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const img = await loadImage(file);
      const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      // Paper → transparent: light pixels fade out, ink stays.
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        if (lum > 200) px[i + 3] = 0;
        else if (lum > 140) px[i + 3] = Math.round(px[i + 3] * ((200 - lum) / 60));
      }
      ctx.putImageData(data, 0, 0);
      const t = trimCanvas(c, 8) ?? c;
      const blob = await canvasToBlob(t, "image/png");
      await finish({ blob, url: URL.createObjectURL(blob), width: t.width, height: t.height });
    } catch {
      toast.error("That image couldn't be opened");
    }
  };

  const remove = (id: string) => {
    const next = listSignatures().filter((s) => s.id !== id);
    writeSignatures(next);
    setSaved(next);
    haptic("tick");
  };

  const modes = [
    ...(saved.length ? [{ value: "saved" as const, label: "Saved" }] : []),
    { value: "draw" as const, label: "Draw", icon: <PenLine className="h-4 w-4" /> },
    { value: "type" as const, label: "Type", icon: <Type className="h-4 w-4" /> },
    { value: "upload" as const, label: "Photo", icon: <ImageUp className="h-4 w-4" /> },
  ];

  return (
    <Sheet open={open} onClose={onClose} title="Add your signature" wide testId="sign-sheet">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented ariaLabel="How to sign" value={mode} onChange={setMode} options={modes} />
          {mode !== "saved" && mode !== "upload" && (
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Ink colour">
              {INKS.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  role="radio"
                  aria-checked={ink === i.id}
                  aria-label={i.label}
                  onClick={() => setInk(i.id)}
                  className={cn("h-9 w-9 rounded-full border-2 transition", ink === i.id ? "scale-110 border-accent" : "border-line")}
                  style={{ background: i.color }}
                />
              ))}
            </div>
          )}
        </div>

        {mode === "saved" && (
          <div className="grid gap-3 sm:grid-cols-2" data-testid="saved-signatures">
            {saved.map((s) => (
              <div key={s.id} className="group relative">
                <button
                  type="button"
                  onClick={async () => {
                    haptic("tick");
                    onPick(await dataUrlToImage(s.dataUrl));
                    onClose();
                  }}
                  className="grid h-28 w-full place-items-center rounded-[18px] border border-line bg-white p-3 transition hover:border-accent hover:ring-4 hover:ring-accent/15"
                  aria-label="Use this signature"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                  <img src={s.dataUrl} alt="" className="max-h-full max-w-full object-contain" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(s.id)}
                  aria-label="Forget this signature"
                  className="absolute end-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-surface/90 text-ink-2 shadow transition hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {mode === "draw" && (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-[18px] border border-line bg-white">
              <canvas
                ref={canvas}
                data-testid="studio-sign-pad"
                aria-label="Signature pad. Draw your signature with a mouse, pen or finger."
                role="img"
                className="block aspect-[1200/420] w-full cursor-crosshair touch-none"
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
              />
              <div aria-hidden className="pointer-events-none absolute inset-x-6 bottom-[22%] border-b border-dashed border-black/20" />
              {!strokes.length && <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-black/35">Sign here with your finger, pen or mouse</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={applyDrawn} disabled={!strokes.length} data-testid="studio-sign-use">
                <Check className="h-4 w-4" /> Use signature
              </Button>
              <Button variant="secondary" onClick={() => setStrokes((s) => s.slice(0, -1))} disabled={!strokes.length}>
                <Undo2 className="h-4 w-4" /> Undo stroke
              </Button>
              <Button variant="ghost" onClick={() => setStrokes([])} disabled={!strokes.length}>
                <Eraser className="h-4 w-4" /> Clear
              </Button>
            </div>
          </div>
        )}

        {mode === "type" && (
          <div className="space-y-3">
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type your name" aria-label="Your name" maxLength={60} dir="auto" />
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Signature style">
              {SCRIPT_FONTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={font === f.id}
                  onClick={() => setFont(f.id)}
                  className={cn("h-20 truncate rounded-[18px] border bg-white px-4 text-3xl transition", font === f.id ? "border-accent ring-4 ring-accent/15" : "border-line hover:border-accent/50")}
                  style={{ fontFamily: f.stack, color }}
                  dir="auto"
                >
                  {typed.trim() || "Your name"}
                </button>
              ))}
            </div>
            <Button onClick={applyTyped} disabled={!typed.trim()}>
              <Check className="h-4 w-4" /> Use signature
            </Button>
          </div>
        )}

        {mode === "upload" && (
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-line bg-surface p-6 text-center transition hover:border-accent/60">
            <ImageUp className="h-6 w-6 text-accent" />
            <span className="font-semibold text-ink">Choose a photo of your signature</span>
            <span className="max-w-sm text-sm text-ink-2">Sign on white paper and snap it — we&apos;ll remove the paper so only the ink remains.</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => (void applyUpload(e.target.files?.[0]), (e.target.value = ""))} />
          </label>
        )}

        {mode !== "saved" && (
          <div className="flex items-center justify-between gap-3 rounded-[18px] bg-surface-2 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-ink">Remember on this device</p>
              <p className="text-xs text-ink-2">Stored only in this browser — never on our servers.</p>
            </div>
            <Switch checked={remember} onChange={setRemember} label="Remember signature" />
          </div>
        )}
      </div>
    </Sheet>
  );
}
