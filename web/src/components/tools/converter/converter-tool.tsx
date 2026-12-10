"use client";
import { Archive, ArrowRightLeft, Download, ImagePlus, MapPinOff, Trash } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { uniqueNames } from "@/components/tools/compressor/logic";
import { zipBlobs } from "@/components/tools/compressor/media";
import { Busy } from "@/components/tools/scanner/common";
import { decodeImage, friendlyError } from "@/components/tools/scanner/pdf";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Dropzone } from "@/components/ui/dropzone";
import { Segmented } from "@/components/ui/segmented";
import { canvasToBlob, deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { formatBytes, replaceExtension } from "@/lib/utils/format";
import { IMAGE_PRESETS } from "@/lib/utils/image-presets";
import { extForMime, isHeic, normalizeHex, OUT_FORMATS, planCanvas, type OutFormat } from "./logic";

interface Item {
  id: string;
  file: File;
  preview: string;
  status: "ready" | "working" | "done" | "error";
  result?: { blob: Blob; url: string; name: string; w: number; h: number };
  error?: string;
}

let seq = 0;
const ACCEPT = "image/*,.heic,.heif,.avif,.webp";

export function ConverterTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [format, setFormat] = useState<OutFormat>("jpeg");
  const [presetId, setPresetId] = useState("original");
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [bg, setBg] = useState("#ffffff");
  const [quality, setQuality] = useState(85);
  const [busy, setBusy] = useState<number | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const set = urls.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const url = (b: Blob) => {
    const u = URL.createObjectURL(b);
    urls.current.add(u);
    return u;
  };

  const preset = IMAGE_PRESETS.find((p) => p.id === presetId) ?? IMAGE_PRESETS[0];
  const fixedSize = preset.fit === "cover";
  const lossy = OUT_FORMATS[format].lossy;

  const add = (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif|avif|webp|jpe?g|png|gif|bmp)$/i.test(f.name));
    if (imgs.length < files.length) toast.error("Only image files can be converted.");
    if (!imgs.length) return;
    setItems((cur) => [...cur, ...imgs.map((file) => ({ id: `v${++seq}`, file, preview: url(file), status: "ready" as const }))]);
    haptic("tick");
  };

  const convertOne = async (it: Item): Promise<Item> => {
    let img;
    try {
      img = await decodeImage(it.file);
    } catch {
      return {
        ...it,
        status: "error",
        error: isHeic(it.file) ? "This browser can't open HEIC photos. Safari can — or use the Deftly app, which converts HEIC on your phone." : "This image can't be opened in this browser.",
      };
    }
    try {
      const p = planCanvas(img.width, img.height, preset, fit);
      const c = document.createElement("canvas");
      c.width = p.cw;
      c.height = p.ch;
      const ctx = c.getContext("2d")!;
      if (format === "jpeg" || p.padded) {
        ctx.fillStyle = normalizeHex(bg);
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img.source, p.sx, p.sy, p.sw, p.sh, p.dx, p.dy, p.dw, p.dh);
      const blob = await canvasToBlob(c, OUT_FORMATS[format].mime, lossy ? quality / 100 : undefined);
      c.width = c.height = 0;
      const name = replaceExtension(it.file.name, extForMime(blob.type));
      return { ...it, status: "done", error: blob.type !== OUT_FORMATS[format].mime ? `Saved as ${extForMime(blob.type).toUpperCase()} — this browser can't write ${OUT_FORMATS[format].label}.` : undefined, result: { blob, url: url(blob), name, w: p.cw, h: p.ch } };
    } catch (e) {
      return { ...it, status: "error", error: friendlyError(e, "Couldn't convert this image.") };
    } finally {
      img.close();
    }
  };

  const run = async () => {
    if (!items.length) return;
    setBusy(0);
    const list = items;
    for (let i = 0; i < list.length; i++) {
      setItems((cur) => cur.map((x) => (x.id === list[i].id ? { ...x, status: "working" } : x)));
      const out = await convertOne(list[i]);
      setItems((cur) => cur.map((x) => (x.id === out.id ? out : x)));
      setBusy((i + 1) / list.length);
    }
    setBusy(null);
    haptic("success");
    toast.success("Converted 🎉", { description: "Download each image, or all of them as a .zip." });
  };

  const done = items.filter((i) => i.status === "done" && i.result);
  const downloadAll = async () => {
    const names = uniqueNames(done.map((i) => i.result!.name));
    try {
      const zip = await zipBlobs(done.map((i, n) => ({ name: names[n], blob: i.result!.blob })));
      await deliverResult(zip, "Deftly images.zip", "converter", { files: done.length });
    } catch (e) {
      toast.error(friendlyError(e, "Couldn't make the zip."));
    }
  };

  // Settings changed after converting → results are stale.
  const markStale = () => setItems((cur) => cur.map((i) => (i.status === "done" || i.status === "error" ? { ...i, status: "ready", result: undefined, error: undefined } : i)));

  return (
    <div className="space-y-5">
      <Dropzone
        accept={ACCEPT}
        multiple
        onFiles={add}
        testId="converter-dropzone"
        icon={<ImagePlus className="h-6 w-6" />}
        title={items.length ? "Add more images" : "Drop photos to convert"}
        subtitle="HEIC, PNG, JPG, WebP, AVIF → JPG, PNG or WebP. Free · runs on your device."
        className={items.length ? "min-h-0 p-6" : undefined}
      />

      <div className="card space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">Convert to</p>
            <div data-testid="converter-format">
              <Segmented
                ariaLabel="Output format"
                value={format}
                onChange={(v) => {
                  setFormat(v);
                  markStale();
                }}
                options={(Object.keys(OUT_FORMATS) as OutFormat[]).map((f) => ({ value: f, label: OUT_FORMATS[f].label }))}
              />
            </div>
          </div>
          <div className="space-y-2">
            <label htmlFor="cv-preset" className="block text-sm font-medium text-ink">
              Size
            </label>
            <Select
              id="cv-preset"
              value={presetId}
              onChange={(e) => {
                setPresetId(e.target.value);
                markStale();
              }}
              data-testid="converter-preset"
            >
              {IMAGE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>
          {fixedSize && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-ink">Fit</p>
              <div data-testid="converter-fit">
                <Segmented
                  ariaLabel="Fit"
                  value={fit}
                  onChange={(v) => {
                    setFit(v);
                    markStale();
                  }}
                  options={[
                    { value: "cover", label: "Fill (crop)" },
                    { value: "contain", label: "Whole photo" },
                  ]}
                />
              </div>
            </div>
          )}
          {(format === "jpeg" || (fixedSize && fit === "contain")) && (
            <div className="space-y-2">
              <label htmlFor="cv-bg" className="block text-sm font-medium text-ink">
                Background {format === "jpeg" ? "(for transparent areas)" : ""}
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="cv-bg"
                  type="color"
                  value={bg}
                  onChange={(e) => {
                    setBg(e.target.value);
                    markStale();
                  }}
                  className="h-11 w-16 cursor-pointer rounded-xl border border-line bg-surface p-1"
                  data-testid="converter-bg"
                />
                <span className="font-mono text-sm text-ink-2">{bg}</span>
              </div>
            </div>
          )}
          {lossy && (
            <div className="space-y-2 sm:col-span-2">
              <label htmlFor="cv-q" className="block text-sm font-medium text-ink">
                Quality · {quality}%
              </label>
              <input
                id="cv-q"
                type="range"
                min={40}
                max={100}
                step={5}
                value={quality}
                onChange={(e) => {
                  setQuality(Number(e.target.value));
                  markStale();
                }}
                className="w-full accent-[var(--accent)]"
                data-testid="converter-quality"
              />
            </div>
          )}
        </div>
        {preset.id === "passport" && <p className="text-xs text-ink-3">413 × 531 px = 35 × 45 mm at 300 dpi — print at “actual size”.</p>}
        <p className="flex items-start gap-2 text-sm text-ink-2">
          <MapPinOff className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          Location and camera info (EXIF) is removed automatically — re-saving the image leaves it behind.
        </p>
      </div>

      {items.length > 0 && (
        <>
          {busy !== null ? (
            <Busy label={`Converting… ${Math.round(busy * 100)}%`} value={busy} />
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={run} data-testid="converter-run">
                <ArrowRightLeft className="h-5 w-5" /> Convert {items.length} image{items.length === 1 ? "" : "s"}
              </Button>
              {done.length > 1 && (
                <Button size="lg" variant="secondary" onClick={downloadAll} data-testid="converter-zip">
                  <Archive className="h-5 w-5" /> Download all (.zip)
                </Button>
              )}
              <Button variant="ghost" onClick={() => setItems([])}>
                Clear
              </Button>
            </div>
          )}

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Images">
            {items.map((it) => (
              <li key={it.id} data-testid="converter-item" data-status={it.status} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="relative grid aspect-square place-items-center bg-surface-2 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                  <img
                    src={it.result?.url ?? it.preview}
                    alt={it.file.name}
                    className={cn("max-h-full max-w-full rounded-md object-contain", it.status === "working" && "animate-pulse")}
                    onError={(e) => ((e.currentTarget as HTMLImageElement).style.visibility = "hidden")}
                  />
                  {it.status === "done" && <span className="absolute end-2 top-2 rounded-full bg-success px-2 py-0.5 text-[11px] font-semibold text-white">{OUT_FORMATS[format].label}</span>}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3">
                  <p className="truncate text-sm font-medium text-ink" title={it.file.name}>
                    {it.result?.name ?? it.file.name}
                  </p>
                  <p className="text-xs text-ink-2">
                    {formatBytes(it.file.size)}
                    {it.result ? ` → ${formatBytes(it.result.blob.size)} · ${it.result.w}×${it.result.h}` : ""}
                  </p>
                  {it.error && <p className={cn("text-xs", it.status === "error" ? "text-danger" : "text-warning")}>{it.error}</p>}
                  <div className="mt-auto flex items-center justify-between pt-1">
                    {it.result ? (
                      <Button size="sm" variant="secondary" onClick={() => deliverResult(it.result!.blob, it.result!.name, "converter")} data-testid="converter-download">
                        <Download className="h-4 w-4" /> Save
                      </Button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${it.file.name}`}
                      onClick={() => setItems((cur) => cur.filter((x) => x.id !== it.id))}
                      className="grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-danger"
                    >
                      <Trash className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {!items.length && <p className="text-center text-sm text-ink-3">📸 iPhone photos (HEIC) open in Safari; other browsers may need the Deftly app.</p>}
    </div>
  );
}
