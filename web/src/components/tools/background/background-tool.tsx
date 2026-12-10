"use client";
import {
  Archive,
  Check,
  Download,
  ImagePlus,
  MousePointerClick,
  Pipette,
  RotateCcw,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash,
  TriangleExclamationPoint,
  WandSparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { toast } from "sonner";
import { AiBadge } from "@/components/site/ai-badge";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { LensLoader } from "@/components/ui/lens-loader";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { canvasToBlob, deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { newId } from "@/lib/client/local-store";
import { cn } from "@/lib/utils/cn";
import { AiBackgroundPanel, type AiImage } from "./ai-background-panel";
import { aiErrorToast } from "./ai-errors";
import { bitmapSize, CHECKER_STYLE, closeBitmap, decodeImage, releaseCanvas, thumbnailUrl, type Bitmap } from "./canvas";
import { CompareSlider } from "./compare-slider";
import { Chip, Swatch } from "./controls";
import { removeOnDevice, removeWithAi, type CutoutResult, type EngineId, type Point, type Stage } from "./engines";
import { aiSizeFor, fitWithin, MAX_SIDE, OUTPUT_SIZES, outputDims, outputName, resultKind, uniqueNames, type OutputSizeId, type Size } from "./geometry";
import type { Bounds } from "./mask";
import { GRADIENTS, gradientCss, renderBefore, renderComposite, SOLID_COLORS, STUDIO_CSS, type BackdropSpec, type Look, type RenderInput } from "./render";

type Status = "idle" | "queued" | "working" | "done" | "error";
type Mode = "cutout" | "product" | "ai";
type Format = "png" | "jpg";

interface Item {
  id: string;
  file: File;
  name: string;
  /** Original photo (object URL) for thumbnails and the tap-to-pick view. */
  srcUrl: string;
  status: Status;
  /** Engine to use when this item's turn comes. */
  want: EngineId;
  /** Tap-to-pick point (normalised) for a re-run on this device. */
  point?: Point;
  stage?: Stage;
  work?: Size;
  cutout?: Blob;
  thumbUrl?: string;
  bounds?: Bounds | null;
  engine?: EngineId;
  error?: string;
}

interface Preview {
  id: string;
  before: string;
  after: string;
  w: number;
  h: number;
}

const MAX_BATCH = 30;
const PREVIEW_MAX = 1200;
const ACCEPT = "image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp";

const STAGE_TEXT: Record<Stage, string> = {
  model: "Getting the on-device model ready (first time only)…",
  working: "Finding the subject…",
  upload: "Sending to Deftly AI…",
};

const MODES = [
  { value: "cutout" as const, label: "Cut-out", icon: <Scissors className="h-4 w-4" /> },
  { value: "product" as const, label: "Product shot", icon: <ShoppingBag className="h-4 w-4" /> },
  { value: "ai" as const, label: "AI background", icon: <WandSparkles className="h-4 w-4" /> },
];

const errorMessage = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

function backdropFor(id: string, custom: string): BackdropSpec {
  if (id === "transparent") return { kind: "transparent" };
  if (id === "blur") return { kind: "blur" };
  if (id === "custom") return { kind: "color", color: custom };
  if (id.startsWith("gradient:")) return { kind: "gradient", id: id.slice(9) };
  const solid = SOLID_COLORS.find((c) => c.id === id);
  return solid ? { kind: "color", color: solid.color } : { kind: "transparent" };
}

export function BackgroundTool() {
  const { config, loaded } = useConfig();
  const { user, loading: authLoading, getToken } = useAuth();
  const aiRemovalOn = config.features.remoteBackgroundRemoval;
  const aiAvailable = aiRemovalOn && !!user;
  const [enginePref, setEnginePref] = useState<EngineId | null>(null);
  const engine: EngineId = aiAvailable ? (enginePref ?? "ai") : "device";

  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const addInput = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<Mode>("cutout");
  const [backdropId, setBackdropId] = useState("transparent");
  const [customColor, setCustomColor] = useState("#FFD6DA");
  const [productBg, setProductBg] = useState<"white" | "grey">("white");
  const [shadow, setShadow] = useState(true);
  const [aiCentre, setAiCentre] = useState(true);
  const [aiImage, setAiImage] = useState<AiImage | null>(null);
  const aiRef = useRef<AiImage | null>(null);
  const [size, setSize] = useState<OutputSizeId>("original");
  const [zipFormat, setZipFormat] = useState<Format>("png");
  const [exporting, setExporting] = useState<{ label: string; value: number | null } | null>(null);
  const [picking, setPicking] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const previewUrls = useRef<string[]>([]);
  const decoded = useRef<{ id: string; cutout: Blob; original: Bitmap; cut: Bitmap } | null>(null);

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;
  const doneItems = items.filter((i) => i.status === "done");
  const idleCount = items.filter((i) => i.status === "idle").length;
  const finished = items.filter((i) => i.status === "done" || i.status === "error").length;

  const look: Look = useMemo(() => {
    if (mode === "product") return { layout: "product", backdrop: productBg === "white" ? { kind: "color", color: "#FFFFFF" } : { kind: "studio" }, shadow };
    if (mode === "ai") return { layout: aiCentre ? "product" : "keep", backdrop: aiImage ? { kind: "ai" } : { kind: "transparent" }, shadow: aiCentre };
    return { layout: "keep", backdrop: backdropFor(backdropId, customColor), shadow: false };
  }, [mode, productBg, shadow, aiCentre, aiImage, backdropId, customColor]);

  // ───────── items & queue ─────────
  const commit = useCallback((fn: (prev: Item[]) => Item[]) => {
    itemsRef.current = fn(itemsRef.current);
    setItems(itemsRef.current);
  }, []);
  const patch = useCallback((id: string, p: Partial<Item>) => commit((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i))), [commit]);

  useEffect(() => {
    abortRef.current = new AbortController();
    return () => abortRef.current?.abort();
  }, []);

  const processOne = useCallback(
    async (item: Item) => {
      patch(item.id, { status: "working", stage: item.want === "ai" ? "upload" : "working", error: undefined });
      let original: Bitmap | null = null;
      try {
        original = await decodeImage(item.file, item.name);
        const natural = bitmapSize(original);
        const work = fitWithin(natural.w, natural.h, MAX_SIDE);
        const onStage = (stage: Stage) => patch(item.id, { stage });
        let result: CutoutResult;
        if (item.want === "ai") {
          try {
            result = await removeWithAi(item.file, original, work, { maxUploadMb: config.limits.maxUploadMb, token: getToken, signal: abortRef.current?.signal });
            if (result.resized) toast.message(`${item.name} was resized to fit the AI upload limit.`);
          } catch (e) {
            if ((e as Error)?.name === "AbortError") throw e;
            aiErrorToast(e, "Removed it on this device instead — free.");
            result = await removeOnDevice(original, work, { onStage });
          }
        } else {
          result = await removeOnDevice(original, work, { point: item.point, onStage });
        }
        const cut = await decodeImage(result.blob);
        let thumbUrl: string;
        try {
          thumbUrl = await thumbnailUrl(cut);
        } finally {
          closeBitmap(cut);
        }
        const current = itemsRef.current.find((i) => i.id === item.id);
        if (!current) {
          URL.revokeObjectURL(thumbUrl);
          return;
        }
        if (current.thumbUrl) URL.revokeObjectURL(current.thumbUrl);
        patch(item.id, { status: "done", stage: undefined, work, cutout: result.blob, bounds: result.bounds, engine: result.engine, thumbUrl });
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
        patch(item.id, { status: "error", stage: undefined, error: errorMessage(e) });
      } finally {
        closeBitmap(original);
      }
    },
    [patch, getToken, config.limits.maxUploadMb],
  );

  const runQueue = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    let ok = 0;
    let failed = 0;
    try {
      for (;;) {
        const next = itemsRef.current.find((i) => i.status === "queued");
        if (!next) break;
        await processOne(next);
        const status = itemsRef.current.find((i) => i.id === next.id)?.status;
        if (status === "done") ok++;
        else if (status === "error") failed++;
      }
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
    if (ok) {
      haptic("success");
      toast.success(ok === 1 ? "Background removed 🎉" : `${ok} backgrounds removed 🎉`, { description: "Pick a backdrop, then download." });
    } else if (failed) haptic("error");
  }, [processOne]);

  const addFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i.test(f.name));
    if (images.length < files.length) toast.error("Some files weren't photos, so they were skipped.");
    const room = MAX_BATCH - itemsRef.current.length;
    if (room <= 0) {
      toast.error(`Up to ${MAX_BATCH} photos at a time. Download or clear some first.`);
      return;
    }
    if (images.length > room) toast.message(`Added the first ${room} — up to ${MAX_BATCH} photos at a time.`);
    const added: Item[] = images.slice(0, room).map((file) => ({
      id: newId(),
      file,
      name: file.name || "photo.jpg",
      srcUrl: URL.createObjectURL(file),
      status: engine === "device" ? "queued" : "idle",
      want: engine,
    }));
    if (!added.length) return;
    haptic("tick");
    commit((prev) => [...prev, ...added]);
    if (!itemsRef.current.some((i) => i.id === selectedId)) setSelectedId(added[0].id);
    if (engine === "device") void runQueue();
  };

  const startIdle = () => {
    commit((prev) => prev.map((i) => (i.status === "idle" ? { ...i, status: "queued", want: engine } : i)));
    void runQueue();
  };

  const retry = (item: Item) => {
    patch(item.id, { status: "queued", want: engine, point: undefined, error: undefined });
    void runQueue();
  };

  const repick = (item: Item, point: Point) => {
    setPicking(false);
    if (runningRef.current) {
      toast.message("Hang on — finishing the other photos first.");
    }
    patch(item.id, { status: "queued", want: "device", point });
    void runQueue();
  };

  const dropDecoded = () => {
    if (decoded.current) {
      closeBitmap(decoded.current.original);
      closeBitmap(decoded.current.cut);
      decoded.current = null;
    }
  };

  const removeItem = (id: string) => {
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it) return;
    URL.revokeObjectURL(it.srcUrl);
    if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
    if (decoded.current?.id === id) dropDecoded();
    commit((prev) => prev.filter((i) => i.id !== id));
    if (picking && selected?.id === id) setPicking(false);
  };

  const clearAll = () => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    for (const i of itemsRef.current) {
      URL.revokeObjectURL(i.srcUrl);
      if (i.thumbUrl) URL.revokeObjectURL(i.thumbUrl);
    }
    dropDecoded();
    commit(() => []);
    setSelectedId(null);
    setPicking(false);
  };

  // Free everything when leaving the page.
  useEffect(() => {
    const urls = previewUrls;
    const list = itemsRef;
    const ai = aiRef;
    const dec = decoded;
    return () => {
      for (const i of list.current) {
        URL.revokeObjectURL(i.srcUrl);
        if (i.thumbUrl) URL.revokeObjectURL(i.thumbUrl);
      }
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      if (ai.current) {
        closeBitmap(ai.current.bitmap);
        URL.revokeObjectURL(ai.current.url);
      }
      if (dec.current) {
        closeBitmap(dec.current.original);
        closeBitmap(dec.current.cut);
      }
    };
  }, []);

  // ───────── rendering ─────────
  /** Decoded bitmaps for the selected photo (kept), or fresh ones for others (released after use). */
  const decodeFor = useCallback(async (item: Item, keep: boolean) => {
    const c = decoded.current;
    if (c && c.id === item.id && c.cutout === item.cutout) return { original: c.original, cut: c.cut, release: () => {} };
    const [original, cut] = await Promise.all([decodeImage(item.file, item.name), decodeImage(item.cutout!)]);
    if (!keep) {
      return {
        original,
        cut,
        release: () => {
          closeBitmap(original);
          closeBitmap(cut);
        },
      };
    }
    if (decoded.current) {
      closeBitmap(decoded.current.original);
      closeBitmap(decoded.current.cut);
    }
    decoded.current = { id: item.id, cutout: item.cutout!, original, cut };
    return { original, cut, release: () => {} };
  }, []);

  const inputFor = useCallback(
    (item: Item, original: Bitmap, cut: Bitmap): RenderInput => ({
      original,
      cutout: cut,
      work: item.work!,
      bounds: item.bounds ?? null,
      look,
      size,
      aiImage: aiImage?.bitmap ?? null,
    }),
    [look, size, aiImage],
  );

  useEffect(() => {
    const item = selected;
    if (!item || item.status !== "done" || !item.cutout || !item.work) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const d = await decodeFor(item, true);
        if (cancelled) return;
        const input = { ...inputFor(item, d.original, d.cut), maxSide: PREVIEW_MAX };
        const after = renderComposite(input);
        const before = renderBefore(input);
        const w = after.width;
        const h = after.height;
        const [a, b] = await Promise.all([canvasToBlob(after, "image/png"), canvasToBlob(before, "image/jpeg", 0.85)]);
        releaseCanvas(after);
        releaseCanvas(before);
        if (cancelled) return;
        const next: Preview = { id: item.id, before: URL.createObjectURL(b), after: URL.createObjectURL(a), w, h };
        previewUrls.current.forEach((u) => URL.revokeObjectURL(u));
        previewUrls.current = [next.before, next.after];
        setPreview(next);
      } catch (e) {
        if (!cancelled) toast.error(errorMessage(e));
      }
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selected, decodeFor, inputFor]);

  const exportOne = async (item: Item, format: Format, keep: boolean) => {
    const d = await decodeFor(item, keep);
    try {
      const canvas = renderComposite({ ...inputFor(item, d.original, d.cut), opaque: format === "jpg" });
      const blob = await canvasToBlob(canvas, format === "png" ? "image/png" : "image/jpeg", 0.92);
      releaseCanvas(canvas);
      return { blob, name: outputName(item.name, resultKind(look.layout, look.backdrop.kind), format) };
    } finally {
      d.release();
    }
  };

  const meta = (extra: Record<string, unknown> = {}) => ({ mode, layout: look.layout, backdrop: look.backdrop.kind, size, ...extra });

  const downloadOne = async (format: Format) => {
    if (!selected || selected.status !== "done" || exporting) return;
    setExporting({ label: "Preparing your image…", value: null });
    try {
      const { blob, name } = await exportOne(selected, format, true);
      await deliverResult(blob, name, "background", meta({ engine: selected.engine }));
    } catch (e) {
      haptic("error");
      toast.error(errorMessage(e));
    } finally {
      setExporting(null);
    }
  };

  const downloadZip = async () => {
    const list = itemsRef.current.filter((i) => i.status === "done");
    if (!list.length || exporting) return;
    try {
      const { zipSync } = await import("fflate");
      const outputs: { name: string; bytes: Uint8Array }[] = [];
      for (let n = 0; n < list.length; n++) {
        setExporting({ label: `Preparing ${n + 1} of ${list.length}…`, value: n / list.length });
        const { blob, name } = await exportOne(list[n], zipFormat, list[n].id === selected?.id);
        outputs.push({ name, bytes: new Uint8Array(await blob.arrayBuffer()) });
      }
      setExporting({ label: "Packing the ZIP…", value: 1 });
      const names = uniqueNames(outputs.map((o) => o.name));
      const zip = zipSync(Object.fromEntries(outputs.map((o, k) => [names[k], [o.bytes, { level: 0 }] as [Uint8Array, { level: 0 }]])));
      await deliverResult(new Blob([zip], { type: "application/zip" }), "deftly-backgrounds.zip", "background", meta({ count: list.length, format: zipFormat }));
    } catch (e) {
      haptic("error");
      toast.error(errorMessage(e));
    } finally {
      setExporting(null);
    }
  };

  const onAiImage = (img: AiImage) => {
    const prev = aiRef.current;
    aiRef.current = img;
    setAiImage(img);
    if (prev) {
      closeBitmap(prev.bitmap);
      URL.revokeObjectURL(prev.url);
    }
  };

  const onPick = (e: MouseEvent<HTMLButtonElement>) => {
    if (!selected) return;
    const r = e.currentTarget.getBoundingClientRect();
    const keyboard = e.detail === 0 || r.width === 0;
    const point = keyboard ? { x: 0.5, y: 0.5 } : { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    repick(selected, point);
  };

  // ───────── view ─────────
  const transparentLook = look.backdrop.kind === "transparent";
  const showPreview = selected && selected.status === "done" && preview && preview.id === selected.id;
  const outDims = selected?.work ? outputDims(size, look.layout, selected.work.w, selected.work.h) : null;
  const aiFrame = selected?.work ? outputDims(size, aiCentre ? "product" : "keep", selected.work.w, selected.work.h) : null;
  const aiSize = aiFrame ? aiSizeFor(aiFrame.w, aiFrame.h) : "1024x1024";
  const workAspect = selected?.work ? selected.work.w / selected.work.h : 4 / 3;

  return (
    <div className="space-y-6">
      <section className="card space-y-5 p-5 sm:p-6" aria-label="Photos">
        {items.length === 0 ? (
          <Dropzone
            accept={ACCEPT}
            multiple
            onFiles={addFiles}
            testId="bg-dropzone"
            icon={<ImagePlus className="h-6 w-6" />}
            title="Drop photos here 📸"
            subtitle={
              <>
                or tap to choose · JPG, PNG or WebP · add several at once for batch editing
                <br />
                {engine === "device" ? "Free · runs on your device — nothing is uploaded." : "You'll press Remove background before anything is sent."}
              </>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-ink">
                {items.length} {items.length === 1 ? "photo" : "photos"}
                {doneItems.length > 0 && doneItems.length < items.length && <span className="font-normal text-ink-2"> · {doneItems.length} ready</span>}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => addInput.current?.click()} data-testid="bg-add-more">
                  <ImagePlus className="h-4 w-4" /> Add photos
                </Button>
                <Button size="sm" variant="ghost" onClick={clearAll} data-testid="bg-clear">
                  <Trash className="h-4 w-4" /> Clear
                </Button>
                <input
                  ref={addInput}
                  type="file"
                  accept={ACCEPT}
                  multiple
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden
                  data-testid="bg-add-input"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </div>
            </div>
            <ul className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1 pt-2" aria-label="Photos in this batch">
              {items.map((i) => {
                const active = selected?.id === i.id;
                const statusText = { idle: "waiting", queued: "waiting", working: "working", done: "ready", error: "failed" }[i.status];
                return (
                  <li key={i.id} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(i.id);
                        setPicking(false);
                      }}
                      aria-label={`${i.name} — ${statusText}`}
                      aria-current={active ? "true" : undefined}
                      data-testid="bg-item"
                      data-status={i.status}
                      className={cn(
                        "relative block h-20 w-20 overflow-hidden rounded-2xl border transition-shadow",
                        active ? "border-accent ring-2 ring-accent/35" : "border-line hover:border-accent/50",
                      )}
                      style={i.thumbUrl ? CHECKER_STYLE : undefined}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={i.thumbUrl ?? i.srcUrl} alt="" className={cn("h-full w-full", i.thumbUrl ? "object-contain" : "object-cover")} />
                      {(i.status === "working" || i.status === "queued") && (
                        <span className="absolute inset-0 grid place-items-center bg-surface/60">{i.status === "working" ? <LensLoader size={28} /> : <span className="text-[11px] font-semibold text-ink">Waiting</span>}</span>
                      )}
                      {i.status === "error" && (
                        <span className="absolute inset-0 grid place-items-center bg-surface/70">
                          <TriangleExclamationPoint className="h-6 w-6 text-danger" />
                        </span>
                      )}
                      {i.status === "done" && (
                        <span className="absolute bottom-1 end-1 grid h-5 w-5 place-items-center rounded-full bg-success text-paper">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(i.id)}
                      aria-label={`Remove ${i.name}`}
                      data-testid="bg-item-remove"
                      className="absolute -end-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-paper shadow-md transition-transform hover:scale-110"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {aiAvailable && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">How should we remove the background?</p>
            <div role="group" aria-label="Removal engine" className="flex flex-wrap gap-2">
              <Chip active={engine === "ai"} onClick={() => setEnginePref("ai")} testId="bg-engine-ai">
                <Sparkles className="h-4 w-4" /> HD cutout <AiBadge credits={1} />
              </Chip>
              <Chip active={engine === "device"} onClick={() => setEnginePref("device")} testId="bg-engine-device">
                <Smartphone className="h-4 w-4" /> Free · runs on your device
              </Chip>
            </div>
            <p className="text-xs text-ink-3">
              {engine === "ai"
                ? "Uses 1 AI credit per photo. Each photo is sent securely only when you press Remove background, and nothing is kept."
                : "Free and unlimited. Runs in your browser — photos never leave your device."}
            </p>
          </div>
        )}
        {loaded && !authLoading && aiRemovalOn && !user && (
          <p className="flex items-start gap-2 text-sm text-ink-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>
              Want even cleaner edges?{" "}
              <Link href="/sign-in" className="font-medium text-accent underline-offset-4 hover:underline">
                Sign in
              </Link>{" "}
              for HD AI cutouts. Free on-device removal works without an account.
            </span>
          </p>
        )}

        {idleCount > 0 && (
          <Button size="lg" className="w-full sm:w-auto" onClick={startIdle} data-testid="bg-remove">
            {engine === "ai" ? <Sparkles className="h-5 w-5" /> : <Scissors className="h-5 w-5" />}
            Remove background{idleCount > 1 ? ` (${idleCount})` : ""}
            {engine === "ai" && <AiBadge credits={idleCount} />}
          </Button>
        )}

        {running && (
          <div className="space-y-2" aria-live="polite">
            <Progress value={items.length ? finished / items.length : null} label="Removing backgrounds" />
            <p className="text-sm text-ink-2">
              Removing backgrounds… {finished} of {items.length} done
            </p>
          </div>
        )}
      </section>

      {selected && (
        <section className="card p-4 sm:p-6" aria-label="Editor" data-testid="bg-editor">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            {/* Preview */}
            <div className="space-y-3">
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-semibold text-ink" title={selected.name}>
                  {selected.name}
                </p>
                {selected.status === "done" &&
                  (selected.engine === "ai" ? (
                    <Badge tone="spark">
                      <Sparkles className="h-3 w-3" /> HD cutout
                    </Badge>
                  ) : (
                    <Badge tone="success">
                      <ShieldCheck className="h-3 w-3" /> Free · runs on your device
                    </Badge>
                  ))}
              </div>

              {picking && selected.status === "done" ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onPick}
                    aria-label="Tap the subject you want to keep (Enter picks the centre)"
                    data-testid="bg-pick-area"
                    className="relative mx-auto block cursor-crosshair overflow-hidden rounded-[20px] border-2 border-accent"
                    style={{ aspectRatio: `${workAspect}`, width: `min(100%, calc(60vh * ${workAspect.toFixed(4)}))` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={selected.srcUrl} alt={`Original: ${selected.name}`} className="h-full w-full object-contain" draggable={false} />
                    <span className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-surface/85 px-3 py-1.5 text-sm font-semibold text-ink shadow">Tap the thing you want to keep 👆</span>
                  </button>
                  <div className="flex justify-center">
                    <Button size="sm" variant="ghost" onClick={() => setPicking(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : showPreview ? (
                <CompareSlider before={preview.before} after={preview.after} width={preview.w} height={preview.h} checker={transparentLook} />
              ) : selected.status === "error" ? (
                <div className="grid min-h-64 place-items-center rounded-[20px] border border-danger/30 bg-danger/5 p-6 text-center" role="alert">
                  <div className="space-y-3">
                    <TriangleExclamationPoint className="mx-auto h-8 w-8 text-danger" />
                    <p className="max-w-sm text-sm text-ink">{selected.error}</p>
                    <Button size="sm" variant="secondary" onClick={() => retry(selected)} data-testid="bg-retry">
                      <RotateCcw className="h-4 w-4" /> Try again
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  className="relative mx-auto overflow-hidden rounded-[20px] border border-line"
                  style={{ aspectRatio: `${workAspect}`, width: `min(100%, calc(60vh * ${workAspect.toFixed(4)}))`, minHeight: 200 }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={selected.srcUrl} alt={`Original: ${selected.name}`} className={cn("h-full w-full object-contain", selected.status !== "idle" && "opacity-60")} />
                  <div className="absolute inset-0 grid place-items-center p-4">
                    <div className="glass flex max-w-xs flex-col items-center gap-2 rounded-2xl px-5 py-4 text-center" aria-live="polite">
                      {selected.status === "idle" ? (
                        <p className="text-sm font-medium text-ink">Ready when you are 👋 Press Remove background to start.</p>
                      ) : (
                        <>
                          <LensLoader size={36} />
                          <p className="text-sm font-medium text-ink">{selected.stage ? STAGE_TEXT[selected.stage] : selected.status === "queued" ? "Waiting for its turn…" : "Working…"}</p>
                        </>
                      )}
                    </div>
                  </div>
                  {selected.status === "working" && <div aria-hidden className="pointer-events-none absolute inset-x-0 h-0.5 animate-beam bg-accent shadow-[0_0_18px_var(--accent)]" />}
                </div>
              )}

              {selected.status === "done" && !picking && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {selected.bounds === null && (
                    <p className="w-full text-center text-sm text-warning" role="status">
                      We couldn&apos;t find a clear subject. Tap it to pick it.
                    </p>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setPicking(true)} data-testid="bg-pick-subject" disabled={running}>
                    <MousePointerClick className="h-4 w-4" /> Wrong subject? Tap it
                  </Button>
                </div>
              )}
            </div>

            {/* Controls */}
            <div className={cn("space-y-5", selected.status !== "done" && "pointer-events-none opacity-50")} aria-disabled={selected.status !== "done"}>
              <div data-testid="bg-mode">
                <Segmented options={MODES} value={mode} onChange={setMode} ariaLabel="Edit mode" />
              </div>

              {mode === "cutout" && (
                <div className="space-y-4">
                  <div role="group" aria-label="Background" className="-mx-1 flex flex-wrap gap-x-0.5 gap-y-2">
                    <Swatch active={backdropId === "transparent"} onClick={() => setBackdropId("transparent")} label="None" testId="bg-backdrop-transparent" style={CHECKER_STYLE} />
                    {SOLID_COLORS.map((c) => (
                      <Swatch key={c.id} active={backdropId === c.id} onClick={() => setBackdropId(c.id)} label={c.label} testId={`bg-backdrop-${c.id}`} style={{ background: c.color }} />
                    ))}
                    <label className="group flex w-[68px] shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1 text-center">
                      <span
                        className={cn(
                          "relative grid h-14 w-14 place-items-center overflow-hidden rounded-2xl border border-line transition-transform focus-within:ring-2 focus-within:ring-accent/60 group-hover:-translate-y-0.5",
                          backdropId === "custom" && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
                        )}
                        style={{ background: customColor }}
                      >
                        <Pipette className="h-4 w-4 rounded-full bg-surface/80 p-0.5 text-ink" />
                        <input
                          type="color"
                          value={customColor.toLowerCase()}
                          onChange={(e) => {
                            setCustomColor(e.target.value);
                            setBackdropId("custom");
                          }}
                          onClick={() => setBackdropId("custom")}
                          aria-label="Custom background colour"
                          data-testid="bg-backdrop-custom"
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </span>
                      <span className={cn("text-xs leading-tight", backdropId === "custom" ? "font-semibold text-ink" : "text-ink-2")}>Custom</span>
                    </label>
                    <Swatch active={backdropId === "blur"} onClick={() => setBackdropId("blur")} label="Blur" testId="bg-backdrop-blur">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={selected.srcUrl} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-[3px]" />
                    </Swatch>
                    {GRADIENTS.map((g) => (
                      <Swatch
                        key={g.id}
                        active={backdropId === `gradient:${g.id}`}
                        onClick={() => setBackdropId(`gradient:${g.id}`)}
                        label={g.label}
                        testId={`bg-backdrop-gradient-${g.id}`}
                        style={{ backgroundImage: gradientCss(g.id) }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      haptic("tick");
                      setMode("product");
                    }}
                    data-testid="bg-product-shot"
                    className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface-2/60 p-3 text-start transition-colors hover:border-accent/50"
                  >
                    <span className="bg-grad grid h-11 w-11 shrink-0 place-items-center rounded-xl text-accent-ink">
                      <ShoppingBag className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">One-tap product shot</span>
                      <span className="block text-sm text-ink-2">Square, centred, clean backdrop and a soft shadow.</span>
                    </span>
                  </button>
                </div>
              )}

              {mode === "product" && (
                <div className="space-y-4" data-testid="bg-product-panel">
                  <p className="text-sm text-ink-2">Square 1:1 with breathing room around your subject — ready for listings. Pick 2000 × 2000 for marketplaces.</p>
                  <div role="group" aria-label="Product backdrop" className="-mx-1 flex gap-1">
                    <Swatch active={productBg === "white"} onClick={() => setProductBg("white")} label="White" testId="bg-product-white" style={{ background: "#FFFFFF" }} />
                    <Swatch active={productBg === "grey"} onClick={() => setProductBg("grey")} label="Soft grey" testId="bg-product-grey" style={{ backgroundImage: STUDIO_CSS }} />
                  </div>
                  <Switch checked={shadow} onChange={setShadow} label="Soft shadow" description="A gentle contact shadow so the product doesn't look like it's floating." />
                </div>
              )}

              {mode === "ai" && (
                <SignInGate enabled={config.features.aiBackgrounds} what="AI backgrounds">
                  <AiBackgroundPanel size={aiSize} current={aiImage} onImage={onAiImage} centre={aiCentre} onCentre={setAiCentre} />
                </SignInGate>
              )}

              <div className="space-y-3 border-t border-line pt-5">
                <p className="text-sm font-medium text-ink">Size</p>
                <div role="group" aria-label="Output size" className="flex flex-wrap gap-2">
                  {OUTPUT_SIZES.map((s) => (
                    <Chip key={s.id} active={size === s.id} onClick={() => setSize(s.id)} testId={`bg-size-${s.id}`}>
                      {s.label}
                    </Chip>
                  ))}
                </div>
                <p className="text-xs text-ink-3">
                  {OUTPUT_SIZES.find((s) => s.id === size)?.hint}
                  {outDims && ` · ${outDims.w} × ${outDims.h} px`}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="lg" onClick={() => downloadOne("png")} disabled={selected.status !== "done" || !!exporting} data-testid="bg-download-png">
                    <Download className="h-5 w-5" /> Download PNG
                  </Button>
                  <Button size="lg" variant="secondary" onClick={() => downloadOne("jpg")} disabled={selected.status !== "done" || !!exporting} data-testid="bg-download-jpg">
                    JPG
                  </Button>
                </div>
                <p className="text-xs text-ink-3">{transparentLook ? "PNG keeps the background transparent. JPG gets white instead." : "PNG for the best quality, JPG for a smaller file."}</p>

                {doneItems.length > 1 && (
                  <div className="space-y-3 rounded-2xl bg-surface-2/70 p-4">
                    <p className="text-sm text-ink-2">
                      Batch: this look and size apply to all <strong className="text-ink">{doneItems.length}</strong> finished photos.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="dark" onClick={downloadZip} disabled={!!exporting} data-testid="bg-download-zip">
                        <Archive className="h-4 w-4" /> Download all ({doneItems.length}) as ZIP
                      </Button>
                      <div role="group" aria-label="ZIP image format" className="flex gap-1.5">
                        <Chip active={zipFormat === "png"} onClick={() => setZipFormat("png")} testId="bg-zip-png" className="min-h-9 px-3">
                          PNG
                        </Chip>
                        <Chip active={zipFormat === "jpg"} onClick={() => setZipFormat("jpg")} testId="bg-zip-jpg" className="min-h-9 px-3">
                          JPG
                        </Chip>
                      </div>
                    </div>
                  </div>
                )}

                {exporting && (
                  <div className="space-y-2" aria-live="polite">
                    <Progress value={exporting.value} label="Preparing download" />
                    <p className="text-sm text-ink-2">{exporting.label}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
