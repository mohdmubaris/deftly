"use client";
import {
  Archive,
  Brush,
  Check,
  ChevronDown,
  Download,
  ImagePlus,
  Lock,
  MousePointerClick,
  Pipette,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash,
  TriangleExclamationPoint,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { AiBadge, Sparkle } from "@/components/site/ai-badge";
import { ToolIcon } from "@/components/site/tool-icon";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { LensLoader } from "@/components/ui/lens-loader";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { canvasToBlob, deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { newId } from "@/lib/client/local-store";
import { cn } from "@/lib/utils/cn";
import { AiBackgroundPanel, type AiImage } from "./ai-background-panel";
import { aiErrorToast } from "./ai-errors";
import { BrushEditor, Slider } from "./brush-editor";
import { bitmapSize, CHECKER_STYLE, closeBitmap, decodeImage, releaseCanvas, type Bitmap } from "./canvas";
import { CompareSlider } from "./compare-slider";
import { Chip, Swatch } from "./controls";
import { buildCutout, flatCutout } from "./cutout";
import { aiCapabilities, detectWebGpu, isModelReady, removeOnDevice, removeWithAi, type AiCapabilities, type AiShadow, type CutoutResult, type EngineId, type Matte, type Point, type Stage } from "./engines";
import { aiSizeFor, fitWithin, MAX_SIDE, uniqueNames, type Size } from "./geometry";
import { CANVAS_PRESETS, DEFAULT_OUTLINE, DEFAULT_SHADOW, placeCutout, RESOLUTIONS, type ShadowKind } from "./layout";
import type { Bounds } from "./mask";
import { DEFAULT_EDGES, type EdgeSettings } from "./matte";
import { defaultQuality, downloadSizeMb, MODELS, QUALITY_ORDER, type QualityId } from "./models";
import { admit, aiAccess, aiCredits, MAX_BATCH, nextQueued, queueProgress, type PlanId } from "./queue";
import { GRADIENTS, gradientCss, outputSizeFor, renderBefore, renderComposite, SOLID_COLORS, type BackdropSpec, type Look, type RenderInput } from "./render";

type Status = "idle" | "queued" | "working" | "done" | "error";
type Mode = "device" | "ai";
type Format = "png" | "webp" | "jpeg" | "avif";
type Tab = "background" | "shadow" | "outline" | "edges" | "canvas";

interface Item {
  id: string;
  file: File;
  name: string;
  srcUrl: string;
  status: Status;
  want: EngineId;
  quality: QualityId;
  point?: Point;
  stage?: Stage;
  /** Model download progress 0..1 (null = unknown, undefined = not downloading). */
  download?: number | null;
  natural?: Size;
  work?: Size;
  matte?: Matte | null;
  flat?: Blob | null;
  /** Manual brush layer (matte resolution). */
  edit?: Int8Array | null;
  bounds?: Bounds | null;
  engine?: EngineId;
  thumbUrl?: string;
  error?: string;
}

interface Preview {
  id: string;
  before: string;
  after: string;
  w: number;
  h: number;
}

interface Me {
  plan: PlanId;
  isAdmin: boolean;
}

const PREVIEW_MAX = 1200;
const ACCEPT = "image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp";
const FORMATS: { id: Format; label: string; mime: string }[] = [
  { id: "png", label: "PNG", mime: "image/png" },
  { id: "webp", label: "WebP", mime: "image/webp" },
  { id: "jpeg", label: "JPEG", mime: "image/jpeg" },
  { id: "avif", label: "AVIF", mime: "image/avif" },
];
const TABS: { value: Tab; label: string }[] = [
  { value: "background", label: "Background" },
  { value: "shadow", label: "Shadow" },
  { value: "outline", label: "Outline" },
  { value: "edges", label: "Edges" },
  { value: "canvas", label: "Size" },
];
const SHADOW_KINDS: { value: ShadowKind; label: string }[] = [
  { value: "none", label: "None" },
  { value: "drop", label: "Drop" },
  { value: "contact", label: "Ground" },
];
const AI_SHADOWS: { id: AiShadow; label: string }[] = [
  { id: "none", label: "No shadow" },
  { id: "soft", label: "Soft" },
  { id: "hard", label: "Hard" },
  { id: "floating", label: "Floating" },
];
/* Outline colours are drawn into the image itself. */
const OUTLINE_COLORS = [
  { color: "#FFFFFF", label: "White" },
  { color: "#0B0B0C", label: "Black" },
  { color: "#C8283A", label: "Red" },
] as const;

const STAGE_TEXT: Record<Stage, string> = {
  model: "Getting the on-device model ready (first time only)",
  working: "Finding the subject",
  upload: "Sending to Snapdeft AI",
};

const errorMessage = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

function backdropFor(id: string, custom: string, blur: number): BackdropSpec {
  if (id === "transparent") return { kind: "transparent" };
  if (id === "blur") return { kind: "blur", amount: blur };
  if (id === "custom") return { kind: "color", color: custom };
  if (id === "image") return { kind: "image" };
  if (id === "ai") return { kind: "ai" };
  if (id.startsWith("gradient:")) return { kind: "gradient", id: id.slice(9) };
  const solid = SOLID_COLORS.find((c) => c.id === id);
  return solid ? { kind: "color", color: solid.color } : { kind: "transparent" };
}

/** Size to build the cut-out at so the export never upscales it (and never wastes memory). */
function cutoutTarget(look: Look, work: Size, bounds: Bounds | null): Size {
  const out = outputSizeFor(look, work, bounds);
  const place = placeCutout(look.canvas, out, work, bounds, look.padding, look.centre);
  const s = Math.min(1, place.scale);
  return { w: Math.max(1, Math.round(work.w * s)), h: Math.max(1, Math.round(work.h * s)) };
}

async function encode(canvas: HTMLCanvasElement, format: Format): Promise<{ blob: Blob; ext: string }> {
  if (format === "avif") {
    try {
      const { encodeAvif } = await import("@/lib/client/avif-encode");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const buf = await encodeAvif(px.data, px.width, px.height, 60);
      return { blob: new Blob([buf], { type: "image/avif" }), ext: "avif" };
    } catch {
      toast.message("AVIF isn't available in this browser, so this one is WebP");
      return { blob: await canvasToBlob(canvas, "image/webp", 0.92), ext: "webp" };
    }
  }
  const f = FORMATS.find((x) => x.id === format)!;
  const blob = await canvasToBlob(canvas, f.mime, 0.92);
  // Older Safari can't encode WebP and quietly returns PNG.
  if (format === "webp" && blob.type !== "image/webp") return { blob, ext: "png" };
  return { blob, ext: format === "jpeg" ? "jpg" : format };
}

const outputName = (original: string, ext: string) => `${original.replace(/\.[^./\\]+$/, "").replace(/[^\w\- ().]+/g, "_").slice(0, 80) || "photo"}-cutout.${ext}`;

export function BackgroundTool() {
  const { config, loaded } = useConfig();
  const { user, loading: authLoading, getToken } = useAuth();
  const aiRemovalOn = config.features.remoteBackgroundRemoval;

  const [mode, setMode] = useState<Mode>("device");
  const [quality, setQuality] = useState<QualityId>("fast");
  const [webgpu, setWebgpu] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [caps, setCaps] = useState<AiCapabilities | null>(null);
  const [aiShadow, setAiShadow] = useState<AiShadow>("none");
  const [aiRelight, setAiRelight] = useState(false);

  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const addInput = useRef<HTMLInputElement>(null);
  const bgInput = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<Tab>("background");
  const [sheetOpen, setSheetOpen] = useState(true);
  const [backdropId, setBackdropId] = useState("transparent");
  const [customColor, setCustomColor] = useState("#F0EDE8");
  const [blurAmount, setBlurAmount] = useState(5);
  const [shadow, setShadow] = useState(DEFAULT_SHADOW);
  const [outline, setOutline] = useState(DEFAULT_OUTLINE);
  const [canvasPreset, setCanvasPreset] = useState<Look["canvas"]>("original");
  const [resolution, setResolution] = useState<Look["resolution"]>("full");
  const [padding, setPadding] = useState(0.1);
  const [centre, setCentre] = useState(false);
  const [custom, setCustom] = useState<Size>({ w: 1200, h: 1200 });
  const [edges, setEdges] = useState<EdgeSettings>(DEFAULT_EDGES);
  const [format, setFormat] = useState<Format>("png");

  const [userBg, setUserBg] = useState<AiImage | null>(null);
  const [aiBg, setAiBg] = useState<AiImage | null>(null);
  const bgRefs = useRef<{ user: AiImage | null; ai: AiImage | null }>({ user: null, ai: null });
  const [exporting, setExporting] = useState<{ label: string; value: number | null } | null>(null);
  const [picking, setPicking] = useState(false);
  const [refining, setRefining] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const previewUrls = useRef<string[]>([]);
  const decoded = useRef<{ id: string; original: Bitmap; flat: Bitmap | null; flatBlob: Blob | null } | null>(null);
  const [selectedOriginal, setSelectedOriginal] = useState<{ id: string; bitmap: Bitmap } | null>(null);

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;
  const progress = queueProgress(items);
  const doneItems = items.filter((i) => i.status === "done");
  const idleItems = items.filter((i) => i.status === "idle");

  const plan: PlanId | null = me ? (me.isAdmin ? "pro" : me.plan) : null;
  const extras = mode === "ai" && (aiShadow !== "none" || aiRelight);

  const look: Look = useMemo(
    () => ({ backdrop: backdropFor(backdropId, customColor, blurAmount), shadow, outline, canvas: canvasPreset, resolution, padding, centre, custom }),
    [backdropId, customColor, blurAmount, shadow, outline, canvasPreset, resolution, padding, centre, custom],
  );
  const backdropImage = look.backdrop.kind === "image" ? (userBg?.bitmap ?? null) : look.backdrop.kind === "ai" ? (aiBg?.bitmap ?? null) : null;

  // ───────── environment ─────────
  useEffect(() => {
    let live = true;
    void detectWebGpu().then(async (ok) => {
      const initial = await defaultQuality(ok);
      if (!live) return;
      setWebgpu(ok);
      setQuality(initial);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let live = true;
    api<Me>("/api/v1/me", { token: getToken })
      .then((m) => live && setMe(m))
      .catch(() => live && setMe(null));
    return () => {
      live = false;
    };
  }, [user, getToken]);

  useEffect(() => {
    if (!aiRemovalOn) return;
    let live = true;
    void aiCapabilities().then((c) => live && setCaps(c));
    return () => {
      live = false;
    };
  }, [aiRemovalOn]);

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

  const dropDecoded = useCallback(() => {
    if (decoded.current) {
      closeBitmap(decoded.current.original);
      closeBitmap(decoded.current.flat);
      decoded.current = null;
    }
    setSelectedOriginal(null);
  }, []);

  const processOne = useCallback(
    async (item: Item, batch: number) => {
      patch(item.id, { status: "working", stage: item.want === "ai" ? "upload" : isModelReady(item.quality) ? "working" : "model", download: undefined, error: undefined });
      let original: Bitmap | null = null;
      try {
        original = await decodeImage(item.file, item.name);
        const natural = bitmapSize(original);
        const work = fitWithin(natural.w, natural.h, MAX_SIDE);
        const onStage = (stage: Stage) => patch(item.id, { stage });
        const onProgress = (p: { loaded: number; total: number }) => patch(item.id, { stage: "model", download: p.total ? p.loaded / p.total : null });
        let result: CutoutResult;
        if (item.want === "ai") {
          try {
            result = await removeWithAi(item.file, original, work, {
              maxUploadMb: config.limits.maxUploadMb,
              token: getToken,
              signal: abortRef.current?.signal,
              shadow: aiShadow,
              relight: aiRelight,
              batch,
            });
            if (result.resized) toast.message(`${item.name} was resized to fit the AI upload limit`);
          } catch (e) {
            if ((e as Error)?.name === "AbortError") throw e;
            aiErrorToast(e, "Removed it on this device instead, for free.");
            result = await removeOnDevice(original, work, { quality: item.quality, onStage, onProgress });
          }
        } else {
          result = await removeOnDevice(original, work, { quality: item.quality, point: item.point, onStage, onProgress });
        }
        // Small transparent thumbnail for the batch strip.
        const t = fitWithin(work.w, work.h, 240);
        let thumb: HTMLCanvasElement;
        if (result.matte) thumb = buildCutout(original, result.matte, DEFAULT_EDGES, null, t, false);
        else {
          const flat = await decodeImage(result.flat!);
          thumb = flatCutout(flat, t);
          closeBitmap(flat);
        }
        const thumbUrl = URL.createObjectURL(await canvasToBlob(thumb, "image/png"));
        releaseCanvas(thumb);
        const current = itemsRef.current.find((i) => i.id === item.id);
        if (!current) {
          URL.revokeObjectURL(thumbUrl);
          return;
        }
        if (current.thumbUrl) URL.revokeObjectURL(current.thumbUrl);
        if (decoded.current?.id === item.id) dropDecoded();
        patch(item.id, {
          status: "done",
          stage: undefined,
          download: undefined,
          natural,
          work,
          matte: result.matte,
          flat: result.flat,
          edit: null,
          bounds: result.bounds,
          engine: result.engine,
          quality: result.quality ?? item.quality,
          thumbUrl,
        });
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
        patch(item.id, { status: "error", stage: undefined, download: undefined, error: errorMessage(e) });
      } finally {
        closeBitmap(original);
      }
    },
    [patch, getToken, config.limits.maxUploadMb, aiShadow, aiRelight, dropDecoded],
  );

  const runQueue = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    let ok = 0;
    let failed = 0;
    const batch = itemsRef.current.filter((i) => i.status === "queued" && i.want === "ai").length;
    try {
      for (;;) {
        const next = nextQueued(itemsRef.current);
        if (!next) break;
        await processOne(next, next.want === "ai" ? batch : 1);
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
      toast.success(ok === 1 ? "Background removed" : `${ok} backgrounds removed`, { description: "Pick a look, then download" });
    } else if (failed) haptic("error");
  }, [processOne]);

  const addFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i.test(f.name));
    if (images.length < files.length) toast.error("Some files weren't photos, so they were skipped");
    const { accepted, rejected } = admit(itemsRef.current.length, images.length);
    if (!accepted) {
      toast.error(`Up to ${MAX_BATCH} photos at a time. Download or clear some first`);
      return;
    }
    if (rejected) toast.message(`Added the first ${accepted}. Up to ${MAX_BATCH} photos at a time`);
    const added: Item[] = images.slice(0, accepted).map((file) => ({
      id: newId(),
      file,
      name: file.name || "photo.jpg",
      srcUrl: URL.createObjectURL(file),
      status: mode === "device" ? "queued" : "idle",
      want: mode,
      quality,
    }));
    haptic("tick");
    commit((prev) => [...prev, ...added]);
    if (!itemsRef.current.some((i) => i.id === selectedId)) setSelectedId(added[0].id);
    if (mode === "device") void runQueue();
  };

  /** Starts idle photos. AI mode waits for this button so nothing is sent by surprise. */
  const startIdle = (engine: EngineId, only?: string) => {
    commit((prev) => prev.map((i) => (i.status === "idle" && (!only || i.id === only) ? { ...i, status: "queued", want: engine, quality } : i)));
    void runQueue();
  };

  const rerun = (item: Item, engine: EngineId, opts: { point?: Point; quality?: QualityId } = {}) => {
    setPicking(false);
    setRefining(false);
    if (runningRef.current) toast.message("Finishing the other photos first");
    patch(item.id, { status: "queued", want: engine, quality: opts.quality ?? quality, point: opts.point, error: undefined });
    void runQueue();
  };

  const removeItem = (id: string) => {
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it) return;
    URL.revokeObjectURL(it.srcUrl);
    if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
    if (decoded.current?.id === id) dropDecoded();
    commit((prev) => prev.filter((i) => i.id !== id));
    if (selected?.id === id) {
      setPicking(false);
      setRefining(false);
    }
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
    setRefining(false);
  };

  useEffect(() => {
    const urls = previewUrls;
    const list = itemsRef;
    const bgs = bgRefs;
    const dec = decoded;
    return () => {
      for (const i of list.current) {
        URL.revokeObjectURL(i.srcUrl);
        if (i.thumbUrl) URL.revokeObjectURL(i.thumbUrl);
      }
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      for (const b of [bgs.current.user, bgs.current.ai]) {
        if (!b) continue;
        closeBitmap(b.bitmap);
        URL.revokeObjectURL(b.url);
      }
      if (dec.current) {
        closeBitmap(dec.current.original);
        closeBitmap(dec.current.flat);
      }
    };
  }, []);

  // ───────── rendering ─────────
  /** Decoded bitmaps for the selected photo (kept), or fresh ones for others (released after use). */
  const decodeFor = useCallback(async (item: Item, keep: boolean) => {
    const c = decoded.current;
    if (c && c.id === item.id && c.flatBlob === (item.flat ?? null)) return { original: c.original, flat: c.flat, release: () => {} };
    const [original, flat] = await Promise.all([decodeImage(item.file, item.name), item.flat ? decodeImage(item.flat) : Promise.resolve(null)]);
    if (!keep) {
      return {
        original,
        flat,
        release: () => {
          closeBitmap(original);
          closeBitmap(flat);
        },
      };
    }
    if (decoded.current) {
      closeBitmap(decoded.current.original);
      closeBitmap(decoded.current.flat);
    }
    decoded.current = { id: item.id, original, flat, flatBlob: item.flat ?? null };
    setSelectedOriginal({ id: item.id, bitmap: original });
    return { original, flat, release: () => {} };
  }, []);

  const cutoutFor = useCallback(
    (item: Item, original: Bitmap, flat: Bitmap | null, target: Size) => (item.matte ? buildCutout(original, item.matte, edges, item.edit ?? null, target) : flatCutout(flat ?? original, target)),
    [edges],
  );

  const inputFor = useCallback(
    (item: Item, original: Bitmap, cutout: HTMLCanvasElement): RenderInput => ({ original, cutout, work: item.work!, bounds: item.bounds ?? null, look, backdropImage }),
    [look, backdropImage],
  );

  useEffect(() => {
    const item = selected;
    if (!item || item.status !== "done" || !item.work || refining) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const d = await decodeFor(item, true);
        if (cancelled) return;
        const cut = cutoutFor(item, d.original, d.flat, fitWithin(item.work!.w, item.work!.h, PREVIEW_MAX));
        const input = { ...inputFor(item, d.original, cut), maxSide: PREVIEW_MAX };
        const after = renderComposite(input);
        const before = renderBefore(input);
        releaseCanvas(cut);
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
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selected, decodeFor, cutoutFor, inputFor, refining]);

  const exportOne = async (item: Item, fmt: Format, keep: boolean) => {
    const d = await decodeFor(item, keep);
    try {
      const cut = cutoutFor(item, d.original, d.flat, cutoutTarget(look, item.work!, item.bounds ?? null));
      const canvas = renderComposite({ ...inputFor(item, d.original, cut), opaque: fmt === "jpeg" });
      releaseCanvas(cut);
      const { blob, ext } = await encode(canvas, fmt);
      releaseCanvas(canvas);
      return { blob, name: outputName(item.name, ext) };
    } finally {
      d.release();
    }
  };

  const meta = (extra: Record<string, unknown> = {}) => ({ backdrop: look.backdrop.kind, shadow: look.shadow.kind, canvas: look.canvas, outline: look.outline.on, format, ...extra });

  const downloadOne = async () => {
    if (!selected || selected.status !== "done" || exporting) return;
    setExporting({ label: "Preparing your image", value: null });
    try {
      const { blob, name } = await exportOne(selected, format, true);
      await deliverResult(blob, name, "background", meta({ engine: selected.engine, quality: selected.quality }));
      haptic("success");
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
        setExporting({ label: `Preparing ${n + 1} of ${list.length}`, value: n / list.length });
        const { blob, name } = await exportOne(list[n], format, list[n].id === selected?.id);
        outputs.push({ name, bytes: new Uint8Array(await blob.arrayBuffer()) });
      }
      setExporting({ label: "Packing the ZIP", value: 1 });
      const names = uniqueNames(outputs.map((o) => o.name));
      const zip = zipSync(Object.fromEntries(outputs.map((o, k) => [names[k], [o.bytes, { level: 0 }] as [Uint8Array, { level: 0 }]])));
      await deliverResult(new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }), "snapdeft-backgrounds.zip", "background", meta({ count: list.length }));
      haptic("success");
    } catch (e) {
      haptic("error");
      toast.error(errorMessage(e));
    } finally {
      setExporting(null);
    }
  };

  const setBackdropImage = (which: "user" | "ai", img: AiImage) => {
    const prev = bgRefs.current[which];
    bgRefs.current[which] = img;
    if (which === "user") setUserBg(img);
    else setAiBg(img);
    if (prev) {
      closeBitmap(prev.bitmap);
      URL.revokeObjectURL(prev.url);
    }
  };

  const onUserBackdrop = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bitmap = await decodeImage(file, file.name);
      setBackdropImage("user", { bitmap, url: URL.createObjectURL(file) });
      setBackdropId("image");
      haptic("tick");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const onPick = (e: MouseEvent<HTMLButtonElement>) => {
    if (!selected) return;
    const r = e.currentTarget.getBoundingClientRect();
    const keyboard = e.detail === 0 || r.width === 0;
    const point = keyboard ? { x: 0.5, y: 0.5 } : { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    rerun(selected, "device", { point, quality: "fast" });
  };

  // ───────── view ─────────
  const transparentLook = look.backdrop.kind === "transparent";
  const showPreview = selected && selected.status === "done" && preview && preview.id === selected.id;
  const outDims = selected?.work ? outputSizeFor(look, selected.work, selected.bounds ?? null) : null;
  const aiSize = outDims ? aiSizeFor(outDims.w, outDims.h) : "1024x1024";
  const workAspect = selected?.work ? selected.work.w / selected.work.h : 4 / 3;
  const access = aiAccess(plan, Math.max(1, idleItems.length));
  const original = selectedOriginal && selected && selectedOriginal.id === selected.id ? selectedOriginal.bitmap : null;
  const canRefine = !!selected?.matte && selected.status === "done" && !!original;

  return (
    <div className="space-y-6">
      <section className="card space-y-5 p-5 sm:p-6" aria-label="Photos">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            ariaLabel="Remover"
            value={mode}
            onChange={setMode}
            options={[
              { value: "device", label: "On-device (free)", icon: <Smartphone className="h-4 w-4" /> },
              { value: "ai", label: "AI (Plus)", icon: <Sparkle className="h-3.5 w-3.5" /> },
            ]}
          />
          {items.length > 0 && (
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => addInput.current?.click()} data-testid="bg-add-more">
                <ImagePlus className="h-4 w-4" /> Add photos
              </Button>
              <Button size="sm" variant="ghost" onClick={clearAll} data-testid="bg-clear">
                <Trash className="h-4 w-4" /> Clear
              </Button>
            </div>
          )}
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

        {mode === "device" ? (
          <div className="space-y-2">
            <div role="group" aria-label="Quality" className="flex flex-wrap gap-2">
              {QUALITY_ORDER.map((q) => (
                <Chip key={q} active={quality === q} onClick={() => setQuality(q)} testId={`bg-quality-${q}`}>
                  {MODELS[q].label}
                  <span className="font-mono text-xs font-normal opacity-70">{isModelReady(q) ? "ready" : `${downloadSizeMb(q, webgpu)} MB`}</span>
                </Chip>
              ))}
            </div>
            <p className="flex items-start gap-1.5 text-xs text-ink-3">
              <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-success" />
              <span>
                {MODELS[quality].hint} Free and unlimited. Photos never leave your device.
                {quality !== "fast" && !isModelReady(quality) && ` The model downloads once (${downloadSizeMb(quality, webgpu)} MB) and your browser keeps it.`}
                {quality === "best" && !webgpu && " This browser has no WebGPU, so it'll be slower."}
              </span>
            </p>
          </div>
        ) : (
          <AiModePanel loaded={loaded && !authLoading} enabled={aiRemovalOn} signedIn={!!user} plan={plan} caps={caps} shadow={aiShadow} onShadow={setAiShadow} relight={aiRelight} onRelight={setAiRelight} />
        )}

        {items.length === 0 ? (
          <Dropzone
            accept={ACCEPT}
            multiple
            onFiles={addFiles}
            testId="bg-dropzone"
            icon={<ToolIcon id="background" size="lg" />}
            title="Drop your photos here"
            subtitle={
              <>
                or tap to choose · JPG, PNG or WebP · up to {MAX_BATCH} at once
                <br />
                {mode === "device" ? "Runs on your device. Nothing is uploaded." : "You'll press Remove background before anything is sent."}
              </>
            }
          />
        ) : (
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
                      setRefining(false);
                    }}
                    aria-label={`${i.name}, ${statusText}`}
                    aria-current={active ? "true" : undefined}
                    data-testid="bg-item"
                    data-status={i.status}
                    className={cn("relative block h-20 w-20 overflow-hidden rounded-[14px] border transition-colors", active ? "border-accent ring-2 ring-accent/30" : "border-line hover:border-ink-3")}
                    style={i.thumbUrl ? CHECKER_STYLE : undefined}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={i.thumbUrl ?? i.srcUrl} alt="" className={cn("h-full w-full", i.thumbUrl ? "object-contain" : "object-cover")} />
                    {(i.status === "working" || i.status === "queued") && (
                      <span className="absolute inset-0 grid place-items-center bg-surface/60">
                        {i.status === "working" ? <LensLoader size={28} /> : <span className="text-[11px] font-medium text-ink">Waiting</span>}
                      </span>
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
                    className="absolute -end-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-paper shadow-sm"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {idleItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {mode === "device" ? (
              <Button size="lg" onClick={() => startIdle("device")} data-testid="bg-remove">
                Remove background{idleItems.length > 1 ? ` (${idleItems.length})` : ""}
              </Button>
            ) : access.allowed ? (
              <Button size="lg" onClick={() => startIdle("ai")} data-testid="bg-remove">
                Remove background{idleItems.length > 1 ? ` (${idleItems.length})` : ""}
                <AiBadge onAccent credits={aiCredits(idleItems.length, extras)} />
              </Button>
            ) : access.need === "pro" && selected?.status === "idle" ? (
              <>
                <Button size="lg" onClick={() => startIdle("ai", selected.id)} data-testid="bg-remove-one">
                  Remove this one <AiBadge onAccent credits={aiCredits(1, extras)} />
                </Button>
                <p className="text-sm text-ink-2">
                  AI on {idleItems.length} photos at once is part of{" "}
                  <Link href="/pricing" className="font-medium text-accent underline-offset-4 hover:underline">
                    Snapdeft Pro
                  </Link>
                  . The on-device remover does the whole batch for free.
                </p>
              </>
            ) : null}
            {mode === "ai" && (
              <Button
                size="lg"
                variant="secondary"
                onClick={() => {
                  setMode("device");
                  startIdle("device");
                }}
                data-testid="bg-remove-device"
              >
                <Smartphone className="h-4 w-4" /> Do it on-device instead
              </Button>
            )}
          </div>
        )}

        {running && (
          <div className="space-y-2" aria-live="polite">
            <Progress value={progress.fraction} label="Removing backgrounds" />
            <p className="font-mono text-xs text-ink-2">
              {progress.finished} / {progress.total} done{progress.failed > 0 && ` · ${progress.failed} failed`}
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
                <p className="min-w-0 truncate text-sm font-medium text-ink" title={selected.name}>
                  {selected.name}
                </p>
                {selected.status === "done" &&
                  (selected.engine === "ai" ? (
                    <Badge tone="accent">
                      <Sparkle className="h-3 w-3" /> AI cut-out
                    </Badge>
                  ) : (
                    <Badge tone="neutral">
                      <ShieldCheck className="h-3 w-3" /> On device · {MODELS[selected.quality].label}
                    </Badge>
                  ))}
              </div>

              {refining && canRefine ? (
                <BrushEditor
                  original={original!}
                  srcUrl={selected.srcUrl}
                  matte={selected.matte!}
                  edges={edges}
                  initial={selected.edit ?? null}
                  onCancel={() => setRefining(false)}
                  onDone={(edit) => {
                    patch(selected.id, { edit });
                    setRefining(false);
                    haptic("success");
                  }}
                />
              ) : picking && selected.status === "done" ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onPick}
                    aria-label="Tap the subject you want to keep (Enter picks the centre)"
                    data-testid="bg-pick-area"
                    className="relative mx-auto block cursor-crosshair overflow-hidden rounded-[24px] border-2 border-accent"
                    style={{ aspectRatio: `${workAspect}`, width: `min(100%, calc(60vh * ${workAspect.toFixed(4)}))` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={selected.srcUrl} alt={`Original: ${selected.name}`} className="h-full w-full object-contain" draggable={false} />
                    <span className="pointer-events-none absolute inset-x-0 top-3 mx-auto w-fit rounded-[14px] bg-surface px-3 py-1.5 text-sm font-medium text-ink shadow-sm">Tap the thing you want to keep</span>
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
                <div className="grid min-h-64 place-items-center rounded-[24px] border border-line bg-surface-2 p-6 text-center" role="alert" data-testid="bg-error">
                  <div className="space-y-3">
                    <TriangleExclamationPoint className="mx-auto h-7 w-7 text-danger" />
                    <p className="max-w-sm text-sm text-ink">{selected.error}</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => rerun(selected, selected.want)} data-testid="bg-retry">
                        <RotateCcw className="h-4 w-4" /> Try again
                      </Button>
                      {selected.quality !== "fast" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setQuality("fast");
                            rerun(selected, "device", { quality: "fast" });
                          }}
                        >
                          Use the Fast model
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="relative mx-auto overflow-hidden rounded-[24px] border border-line" style={{ aspectRatio: `${workAspect}`, width: `min(100%, calc(60vh * ${workAspect.toFixed(4)}))`, minHeight: 200 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={selected.srcUrl} alt={`Original: ${selected.name}`} className={cn("h-full w-full object-contain", selected.status !== "idle" && "opacity-60")} />
                  <div className="absolute inset-0 grid place-items-center p-4">
                    <div className="flex w-full max-w-xs flex-col items-center gap-2 rounded-[24px] border border-line bg-surface px-5 py-4 text-center shadow-sm" aria-live="polite">
                      {selected.status === "idle" ? (
                        <p className="text-sm text-ink">Ready when you are. Press Remove background to start</p>
                      ) : (
                        <>
                          <LensLoader size={32} />
                          <p className="text-sm text-ink">{selected.stage ? STAGE_TEXT[selected.stage] : selected.status === "queued" ? "Waiting for its turn" : "Working"}</p>
                          {selected.stage === "model" && selected.download !== undefined && (
                            <div className="w-full space-y-1">
                              <Progress value={selected.download ?? null} label="Downloading the model" />
                              <p className="font-mono text-xs text-ink-3">
                                {selected.download != null ? `${Math.round(selected.download * 100)}% of ${downloadSizeMb(selected.quality, webgpu)} MB` : "Starting the download"}
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  {selected.status === "working" && <div aria-hidden className="pointer-events-none absolute inset-x-0 h-px animate-beam bg-accent" />}
                </div>
              )}

              {selected.status === "done" && !picking && !refining && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {selected.bounds === null && (
                    <p className="w-full text-center text-sm text-warning" role="status">
                      We couldn&apos;t find a clear subject. Tap it to pick it
                    </p>
                  )}
                  {selected.matte && (
                    <Button size="sm" variant="secondary" onClick={() => setRefining(true)} data-testid="bg-refine" disabled={!canRefine}>
                      <Brush className="h-4 w-4" /> Refine edges
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setPicking(true)} data-testid="bg-pick-subject" disabled={running}>
                    <MousePointerClick className="h-4 w-4" /> Wrong subject? Tap it
                  </Button>
                  {selected.edit && (
                    <Button size="sm" variant="ghost" onClick={() => patch(selected.id, { edit: null })}>
                      <RotateCcw className="h-4 w-4" /> Clear brush edits
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Controls: a bottom sheet on phones, a side column on desktop */}
            <div
              className={cn(
                "space-y-5",
                "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:overflow-y-auto max-lg:rounded-t-[28px] max-lg:glass max-lg:px-4 max-lg:pb-[max(1rem,env(safe-area-inset-bottom))] max-lg:pt-2",
                sheetOpen ? "max-lg:max-h-[58vh]" : "max-lg:max-h-[9.5rem]",
                (selected.status !== "done" || refining) && "pointer-events-none opacity-50 max-lg:hidden",
              )}
              aria-disabled={selected.status !== "done"}
              data-testid="bg-controls"
              data-dock={selected.status === "done" && !refining ? "" : undefined}
            >
              <button
                type="button"
                onClick={() => {
                  haptic("tick");
                  setSheetOpen((v) => !v);
                }}
                className="mx-auto flex w-full items-center justify-center gap-1 py-1 text-ink-3 lg:hidden"
                aria-expanded={sheetOpen}
              >
                <span className="h-1 w-10 rounded-full bg-line" aria-hidden />
                <ChevronDown className={cn("h-4 w-4 transition-transform", !sheetOpen && "rotate-180")} />
                <span className="sr-only">{sheetOpen ? "Collapse controls" : "Expand controls"}</span>
              </button>

              <Segmented
                options={TABS}
                value={tab}
                onChange={(t) => {
                  setTab(t);
                  setSheetOpen(true);
                }}
                ariaLabel="Edit"
              />
              <p className="flex items-center gap-1.5 text-xs text-ink-3">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Applies to every photo in the batch
              </p>

              <div className={cn(!sheetOpen && "max-lg:hidden")}>
                {tab === "background" && (
                  <div className="space-y-4">
                    <div role="group" aria-label="Background" className="-mx-1 flex flex-wrap gap-x-0.5 gap-y-2">
                      <Swatch active={backdropId === "transparent"} onClick={() => setBackdropId("transparent")} label="None" testId="bg-backdrop-transparent" style={CHECKER_STYLE} />
                      {SOLID_COLORS.map((c) => (
                        <Swatch key={c.id} active={backdropId === c.id} onClick={() => setBackdropId(c.id)} label={c.label} testId={`bg-backdrop-${c.id}`} style={{ background: c.color }} />
                      ))}
                      <ColourSwatch label="Custom" value={customColor} active={backdropId === "custom"} testId="bg-backdrop-custom" onChange={(v) => (setCustomColor(v), setBackdropId("custom"))} />
                      {GRADIENTS.map((g) => (
                        <Swatch key={g.id} active={backdropId === `gradient:${g.id}`} onClick={() => setBackdropId(`gradient:${g.id}`)} label={g.label} testId={`bg-backdrop-gradient-${g.id}`} style={{ backgroundImage: gradientCss(g.id) }} />
                      ))}
                      <Swatch active={backdropId === "blur"} onClick={() => setBackdropId("blur")} label="Blur" testId="bg-backdrop-blur">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={selected.srcUrl} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover blur-[3px]" />
                      </Swatch>
                      <Swatch active={backdropId === "image"} onClick={() => (userBg ? setBackdropId("image") : bgInput.current?.click())} label="Your photo" testId="bg-backdrop-image">
                        {userBg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={userBg.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        ) : (
                          <ImagePlus className="h-5 w-5 text-ink-2" />
                        )}
                      </Swatch>
                      <Swatch active={backdropId === "ai"} onClick={() => setBackdropId("ai")} label="AI scene" testId="bg-backdrop-ai">
                        {aiBg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={aiBg.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                        ) : (
                          <Sparkle className="h-5 w-5 text-accent" />
                        )}
                      </Swatch>
                      <input
                        ref={bgInput}
                        type="file"
                        accept={ACCEPT}
                        className="sr-only"
                        tabIndex={-1}
                        aria-hidden
                        onChange={(e) => {
                          void onUserBackdrop(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </div>
                    {backdropId === "blur" && <Slider label="Blur strength" value={blurAmount} min={1} max={12} onChange={setBlurAmount} testId="bg-blur-amount" />}
                    {backdropId === "image" && userBg && (
                      <Button size="sm" variant="ghost" onClick={() => bgInput.current?.click()}>
                        <ImagePlus className="h-4 w-4" /> Choose another photo
                      </Button>
                    )}
                    {backdropId === "ai" && (
                      <SignInGate enabled={config.features.aiBackgrounds} what="AI backgrounds">
                        <AiBackgroundPanel size={aiSize} current={aiBg} onImage={(img) => setBackdropImage("ai", img)} centre={centre} onCentre={setCentre} />
                      </SignInGate>
                    )}
                  </div>
                )}

                {tab === "shadow" && (
                  <div className="space-y-4">
                    <Segmented options={SHADOW_KINDS} value={shadow.kind} onChange={(kind) => setShadow((s) => ({ ...s, kind }))} ariaLabel="Shadow" />
                    {shadow.kind !== "none" ? (
                      <div className="grid gap-3">
                        <Slider label={shadow.kind === "drop" ? "Angle" : "Lean"} value={shadow.angle} min={0} max={360} onChange={(angle) => setShadow((s) => ({ ...s, angle }))} format={(v) => `${v}°`} testId="bg-shadow-angle" />
                        <Slider label="Distance" value={shadow.distance} min={0} max={30} onChange={(distance) => setShadow((s) => ({ ...s, distance }))} />
                        <Slider label="Blur" value={shadow.blur} min={0} max={30} onChange={(blur) => setShadow((s) => ({ ...s, blur }))} />
                        <Slider label="Opacity" value={Math.round(shadow.opacity * 100)} min={0} max={100} onChange={(v) => setShadow((s) => ({ ...s, opacity: v / 100 }))} format={(v) => `${v}%`} />
                      </div>
                    ) : (
                      <p className="text-sm text-ink-2">A drop shadow lifts the subject off the page. A ground shadow makes products sit on the floor.</p>
                    )}
                    {caps?.shadows && (
                      <p className="flex items-start gap-1.5 text-xs text-ink-3">
                        <Sparkle className="mt-0.5 h-3 w-3 shrink-0 text-accent" /> For a photo-real shadow, switch to AI (Plus) and pick an AI shadow
                      </p>
                    )}
                  </div>
                )}

                {tab === "outline" && (
                  <div className="space-y-4">
                    <Switch checked={outline.on} onChange={(on) => setOutline((o) => ({ ...o, on }))} label="Sticker outline" description="A solid border around the subject" />
                    {outline.on && (
                      <>
                        <div role="group" aria-label="Outline colour" className="-mx-1 flex flex-wrap gap-x-0.5">
                          {OUTLINE_COLORS.map((c) => (
                            <Swatch key={c.color} active={outline.color === c.color} onClick={() => setOutline((o) => ({ ...o, color: c.color }))} label={c.label} testId={`bg-outline-${c.label.toLowerCase()}`} style={{ background: c.color }} />
                          ))}
                          <ColourSwatch label="Custom" value={outline.color} active={!OUTLINE_COLORS.some((c) => c.color === outline.color)} testId="bg-outline-custom" onChange={(color) => setOutline((o) => ({ ...o, color }))} />
                        </div>
                        <Slider label="Thickness" value={outline.width} min={1} max={40} onChange={(width) => setOutline((o) => ({ ...o, width }))} testId="bg-outline-width" />
                      </>
                    )}
                  </div>
                )}

                {tab === "edges" && (
                  <div className="space-y-4">
                    {selected.matte ? (
                      <>
                        <Slider label="Feather" value={edges.feather} min={0} max={20} onChange={(feather) => setEdges((e) => ({ ...e, feather }))} testId="bg-edge-feather" />
                        <Slider label="Shift edge" value={edges.shift} min={-20} max={20} onChange={(shift) => setEdges((e) => ({ ...e, shift }))} format={(v) => (v > 0 ? `+${v} grow` : v < 0 ? `${v} shrink` : "0")} testId="bg-edge-shift" />
                        <Slider label="Smooth" value={edges.smooth} min={0} max={20} onChange={(smooth) => setEdges((e) => ({ ...e, smooth }))} testId="bg-edge-smooth" />
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="secondary" onClick={() => setRefining(true)} disabled={!canRefine}>
                            <Brush className="h-4 w-4" /> Erase or restore by hand
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEdges(DEFAULT_EDGES)} disabled={edges === DEFAULT_EDGES}>
                            <RotateCcw className="h-4 w-4" /> Reset
                          </Button>
                        </div>
                        <p className="text-xs text-ink-3">Edge colours are cleaned automatically, so there&apos;s no halo of the old background.</p>
                      </>
                    ) : (
                      <p className="text-sm text-ink-2">This photo has an AI shadow or relighting baked in, so its edges can&apos;t be adjusted. Run it without them to fine-tune.</p>
                    )}
                  </div>
                )}

                {tab === "canvas" && (
                  <div className="space-y-4">
                    <div role="group" aria-label="Canvas" className="flex flex-wrap gap-2">
                      {CANVAS_PRESETS.map((p) => (
                        <Chip key={p.id} active={canvasPreset === p.id} onClick={() => setCanvasPreset(p.id)} testId={`bg-canvas-${p.id}`}>
                          {p.label}
                        </Chip>
                      ))}
                    </div>
                    <p className="text-xs text-ink-3">{CANVAS_PRESETS.find((p) => p.id === canvasPreset)?.hint}</p>
                    {canvasPreset === "custom" ? (
                      <div className="flex items-end gap-2">
                        <NumberBox label="Width" value={custom.w} onChange={(w) => setCustom((c) => ({ ...c, w }))} />
                        <span className="pb-2.5 text-ink-3">×</span>
                        <NumberBox label="Height" value={custom.h} onChange={(h) => setCustom((c) => ({ ...c, h }))} />
                      </div>
                    ) : (
                      <div role="group" aria-label="Resolution" className="flex flex-wrap gap-2">
                        {RESOLUTIONS.map((r) => (
                          <Chip key={r.id} active={resolution === r.id} onClick={() => setResolution(r.id)} testId={`bg-res-${r.id}`} className="min-h-9 px-3">
                            {r.label}
                          </Chip>
                        ))}
                      </div>
                    )}
                    {canvasPreset === "original" ? (
                      <Switch checked={centre} onChange={setCentre} label="Centre the subject" />
                    ) : (
                      <Slider label="Padding" value={Math.round(padding * 100)} min={0} max={40} onChange={(v) => setPadding(v / 100)} format={(v) => `${v}%`} testId="bg-padding" />
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t border-line pt-4">
                <div role="group" aria-label="Format" className="flex flex-wrap gap-1.5">
                  {FORMATS.map((f) => (
                    <Chip key={f.id} active={format === f.id} onClick={() => setFormat(f.id)} testId={`bg-format-${f.id}`} className="min-h-9 px-3">
                      {f.label}
                    </Chip>
                  ))}
                </div>
                {selected.natural && outDims && (
                  <p className="font-mono text-xs tabular-nums text-ink-2" data-testid="bg-readout">
                    {selected.natural.w} × {selected.natural.h} → {outDims.w} × {outDims.h} px
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="lg" onClick={downloadOne} disabled={selected.status !== "done" || !!exporting} data-testid="bg-download">
                    <Download className="h-5 w-5" /> Download
                  </Button>
                  {doneItems.length > 1 && (
                    <Button size="lg" variant="secondary" onClick={downloadZip} disabled={!!exporting} data-testid="bg-download-zip">
                      <Archive className="h-5 w-5" /> All {doneItems.length} as ZIP
                    </Button>
                  )}
                </div>
                <p className="text-xs text-ink-3">
                  {format === "jpeg" && transparentLook ? "JPEG has no transparency, so the background becomes white." : transparentLook ? "PNG, WebP and AVIF keep the background transparent." : "Exported at up to your photo's full resolution."}
                </p>
                {exporting && (
                  <div className="space-y-2" aria-live="polite">
                    <Progress value={exporting.value} label="Preparing download" />
                    <p className="text-sm text-ink-2">{exporting.label}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* Room for the bottom sheet on phones */}
          {selected.status === "done" && !refining && <div aria-hidden className={cn("lg:hidden", sheetOpen ? "h-[58vh]" : "h-36")} />}
        </section>
      )}
    </div>
  );
}

function ColourSwatch({ label, value, active, testId, onChange }: { label: string; value: string; active: boolean; testId: string; onChange: (v: string) => void }) {
  return (
    <label className="flex w-[68px] shrink-0 cursor-pointer flex-col items-center gap-1.5 rounded-[14px] p-1 text-center">
      <span
        className={cn("relative grid h-14 w-14 place-items-center overflow-hidden rounded-[14px] border border-line focus-within:ring-2 focus-within:ring-accent/60", active && "ring-2 ring-accent ring-offset-2 ring-offset-surface")}
        style={{ background: value }}
      >
        <Pipette className="h-4 w-4 rounded-full bg-surface p-0.5 text-ink" />
        <input type="color" value={value.toLowerCase()} onChange={(e) => onChange(e.target.value)} aria-label={`${label} colour`} data-testid={testId} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </span>
      <span className={cn("text-xs leading-tight", active ? "font-medium text-ink" : "text-ink-2")}>{label}</span>
    </label>
  );
}

function NumberBox({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-ink-3">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={16}
        max={MAX_SIDE}
        value={value}
        onChange={(e) => onChange(Math.max(16, Math.min(MAX_SIDE, Number(e.target.value) || 16)))}
        className="h-10 w-28 rounded-[14px] border border-line bg-surface px-3 font-mono text-sm tabular-nums text-ink"
      />
    </label>
  );
}

/** AI mode: options for subscribers, a plain upgrade prompt for everyone else. */
function AiModePanel({
  loaded,
  enabled,
  signedIn,
  plan,
  caps,
  shadow,
  onShadow,
  relight,
  onRelight,
}: {
  loaded: boolean;
  enabled: boolean;
  signedIn: boolean;
  plan: PlanId | null;
  caps: AiCapabilities | null;
  shadow: AiShadow;
  onShadow: (s: AiShadow) => void;
  relight: boolean;
  onRelight: (v: boolean) => void;
}) {
  const { config } = useConfig();
  if (!loaded || (signedIn && plan === null && enabled)) return <Progress value={null} label="Loading" />;
  if (!enabled) return <Notice icon={<Lock className="h-4 w-4" />}>The AI remover isn&apos;t switched on right now. The free on-device remover works as usual.</Notice>;
  if (!signedIn || plan === "free") {
    return (
      <div className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface-2 p-4 sm:flex-row sm:items-center" data-testid="bg-ai-upsell">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-accent text-accent-ink">
          <Sparkle className="h-5 w-5" />
        </span>
        <p className="min-w-0 flex-1 text-sm text-ink">AI remover is part of Snapdeft Plus. The free on-device remover is right here.</p>
        <div className="flex gap-2">
          {!signedIn && (
            <ButtonLink href="/sign-in" size="sm" variant="ghost">
              Sign in
            </ButtonLink>
          )}
          <ButtonLink href="/pricing" size="sm">
            See Plus
          </ButtonLink>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3" data-testid="bg-ai-options">
      <p className="text-sm text-ink-2">
        Studio-grade edges from our AI partner. {config.credits.cutout} AI credits per photo{caps?.shadows ? `, or ${config.credits.cutoutPro} with an AI shadow or relighting` : ""}. Each photo is sent only when you press the button, and nothing is kept.
      </p>
      {caps?.shadows && (
        <>
          <div role="group" aria-label="AI shadow" className="flex flex-wrap gap-2">
            {AI_SHADOWS.map((s) => (
              <Chip key={s.id} active={shadow === s.id} onClick={() => onShadow(s.id)} testId={`bg-ai-shadow-${s.id}`}>
                {s.id !== "none" && <Sparkle className="h-3 w-3" />} {s.label}
              </Chip>
            ))}
          </div>
          <Switch checked={relight} onChange={onRelight} label="AI relight" description="Evens out the lighting on your subject" />
        </>
      )}
      {plan !== "pro" && <p className="text-xs text-ink-3">AI on many photos at once is a Pro perk. Plus does one photo at a time.</p>}
    </div>
  );
}

function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-[14px] bg-surface-2 p-3 text-sm text-ink-2">
      <span className="mt-0.5 shrink-0 text-ink-3">{icon}</span>
      <span>{children}</span>
    </p>
  );
}
