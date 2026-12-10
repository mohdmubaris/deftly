"use client";
import type { FilesetResolver, ImageSegmenter, InteractiveSegmenterLegacy } from "@mediapipe/tasks-vision";
import { api } from "@/lib/client/api";
import { canvasToBlob } from "@/lib/client/files";
import { replaceExtension } from "@/lib/utils/format";
import { bitmapSize, closeBitmap, ctx2d, decodeImage, makeCanvas, measureBounds, releaseCanvas, type Bitmap } from "./canvas";
import { fitWithin, remoteAcceptsType, remoteMaxBytes, type Size } from "./geometry";
import { alphaToRgba, boundsOf, coverage, excludedClassIndices, foregroundFromExcluded, orientToPoint, refineAlpha, scaleBounds, type Bounds } from "./mask";

export type EngineId = "ai" | "device";
export type Stage = "model" | "working" | "upload";
export interface Point {
  x: number;
  y: number;
}

export interface CutoutResult {
  /** Transparent PNG of the subject (any size with the photo's aspect ratio). */
  blob: Blob;
  /** Subject bounds in work-frame coordinates, or null when nothing was found. */
  bounds: Bounds | null;
  engine: EngineId;
  /** True when the photo was shrunk to fit the AI upload limit. */
  resized?: boolean;
}

// ───────────────────────────── On this device (MediaPipe) ─────────────────────────────

const WASM_BASE = "/vendor/mediapipe-wasm";
const DEEPLAB_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite";
const MAGIC_TOUCH_MODEL = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite";
/** Segmentation runs on a downscaled copy; the mask is upscaled (smoothly) to full size. */
const SEG_MAX = 768;
/** DeepLab knows 20 everyday classes. If it finds (almost) nothing, ask Magic Touch about the centre. */
const MIN_COVERAGE = 0.03;
const MAX_COVERAGE = 0.97;

type WasmFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

let fileset: Promise<WasmFileset> | null = null;
let deeplab: Promise<ImageSegmenter> | null = null;
let magic: Promise<InteractiveSegmenterLegacy> | null = null;
let deeplabReady = false;
let magicReady = false;
let cpuOnly = false;

const vision = () => import("@mediapipe/tasks-vision");

function loadFileset(): Promise<WasmFileset> {
  if (fileset) return fileset;
  const p = vision().then((m) => m.FilesetResolver.forVisionTasks(WASM_BASE));
  fileset = p;
  p.catch(() => (fileset = null));
  return p;
}

/** GPU when the browser allows it, CPU otherwise (or after a GPU failure). */
async function withDelegate<T>(make: (o: { delegate: "GPU" | "CPU"; canvas?: HTMLCanvasElement }) => Promise<T>): Promise<T> {
  if (!cpuOnly) {
    try {
      return await make({ delegate: "GPU", canvas: document.createElement("canvas") });
    } catch {
      /* fall through to CPU */
    }
  }
  return make({ delegate: "CPU" });
}

function loadDeeplab(): Promise<ImageSegmenter> {
  if (deeplab) return deeplab;
  const p = (async (): Promise<ImageSegmenter> => {
    const [{ ImageSegmenter }, fs] = await Promise.all([vision(), loadFileset()]);
    const seg = await withDelegate((o) =>
      ImageSegmenter.createFromOptions(fs, {
        baseOptions: { modelAssetPath: DEEPLAB_MODEL, delegate: o.delegate },
        canvas: o.canvas,
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      }),
    );
    deeplabReady = true;
    return seg;
  })();
  deeplab = p;
  p.catch(() => (deeplab = null));
  return p;
}

function loadMagic(): Promise<InteractiveSegmenterLegacy> {
  if (magic) return magic;
  const p = (async (): Promise<InteractiveSegmenterLegacy> => {
    const [{ InteractiveSegmenterLegacy }, fs] = await Promise.all([vision(), loadFileset()]);
    const seg = await withDelegate((o) =>
      InteractiveSegmenterLegacy.createFromOptions(fs, {
        baseOptions: { modelAssetPath: MAGIC_TOUCH_MODEL, delegate: o.delegate },
        canvas: o.canvas,
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      }),
    );
    magicReady = true;
    return seg;
  })();
  magic = p;
  p.catch(() => (magic = null));
  return p;
}

interface RawMask {
  fg: Float32Array;
  w: number;
  h: number;
}

function segmentClasses(seg: ImageSegmenter, input: HTMLCanvasElement): RawMask {
  const res = seg.segment(input);
  try {
    const masks = res.confidenceMasks ?? [];
    if (!masks.length) throw new Error("The model returned no mask.");
    const { width: w, height: h } = masks[0];
    const excluded = excludedClassIndices(seg.getLabels(), masks.length).map((i) => masks[i].getAsFloat32Array());
    return { fg: foregroundFromExcluded(excluded, w * h), w, h };
  } finally {
    res.close();
  }
}

function segmentAtPoint(seg: InteractiveSegmenterLegacy, input: HTMLCanvasElement, p: Point): RawMask {
  const res = seg.segment(input, { keypoint: { x: p.x, y: p.y } });
  try {
    const masks = res.confidenceMasks ?? [];
    if (!masks.length) throw new Error("The model returned no mask.");
    const m = masks[masks.length - 1];
    const fg = orientToPoint(Float32Array.from(m.getAsFloat32Array()), m.width, m.height, p.x, p.y);
    return { fg, w: m.width, h: m.height };
  } finally {
    res.close();
  }
}

/**
 * Removes the background in the browser. Nothing leaves the device.
 * `point` (normalised 0..1) picks the subject explicitly (tap to choose).
 */
export async function removeOnDevice(original: Bitmap, work: Size, opts: { point?: Point; onStage?: (s: Stage) => void } = {}): Promise<CutoutResult> {
  const segSize = fitWithin(work.w, work.h, SEG_MAX);
  const input = makeCanvas(segSize.w, segSize.h);
  ctx2d(input).drawImage(original, 0, 0, input.width, input.height);

  const atPoint = async (p: Point) => {
    opts.onStage?.(magicReady ? "working" : "model");
    const seg = await loadMagic();
    opts.onStage?.("working");
    return segmentAtPoint(seg, input, p);
  };
  const run = async (): Promise<RawMask> => {
    if (opts.point) return atPoint(opts.point);
    opts.onStage?.(deeplabReady ? "working" : "model");
    const seg = await loadDeeplab();
    opts.onStage?.("working");
    const r = segmentClasses(seg, input);
    const c = coverage(r.fg, 0.5);
    return c >= MIN_COVERAGE && c <= MAX_COVERAGE ? r : atPoint({ x: 0.5, y: 0.5 });
  };

  let mask: RawMask;
  try {
    mask = await run();
  } catch (e) {
    if (cpuOnly) throw friendlyModelError(e);
    // A GPU hiccup (lost context, unsupported op): retry once on the CPU.
    cpuOnly = true;
    deeplab = null;
    magic = null;
    deeplabReady = magicReady = false;
    try {
      mask = await run();
    } catch (e2) {
      throw friendlyModelError(e2);
    }
  } finally {
    releaseCanvas(input);
  }

  const alpha = refineAlpha(mask.fg, mask.w, mask.h);
  const maskCanvas = makeCanvas(mask.w, mask.h);
  ctx2d(maskCanvas).putImageData(new ImageData(alphaToRgba(alpha), mask.w, mask.h), 0, 0);

  const out = makeCanvas(work.w, work.h);
  const ctx = ctx2d(out);
  ctx.drawImage(original, 0, 0, work.w, work.h);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(maskCanvas, 0, 0, work.w, work.h);
  releaseCanvas(maskCanvas);

  const b = boundsOf(alpha, mask.w, mask.h, 0.1);
  const bounds = b ? scaleBounds(b, work.w / mask.w, work.h / mask.h) : null;
  const blob = await canvasToBlob(out, "image/png");
  releaseCanvas(out);
  return { blob, bounds, engine: "device" };
}

function friendlyModelError(e: unknown): Error {
  const msg = e instanceof Error ? e.message : "";
  if (/fetch|network|load/i.test(msg)) return new Error("Couldn't download the on-device model. Check your connection and try again.");
  return new Error("On-device removal isn't supported in this browser. Try the latest Chrome, Edge, Safari or Firefox.");
}

// ───────────────────────────── Best quality (Deftly AI) ─────────────────────────────

/**
 * Sends one photo to POST /api/v1/ai/remove-background (only when the user pressed the button).
 * Photos over the limit, or in formats the endpoint doesn't take, are re-encoded as JPEG first.
 */
export async function removeWithAi(
  file: File,
  original: Bitmap,
  work: Size,
  opts: { maxUploadMb: number; token: (force?: boolean) => Promise<string | null>; signal?: AbortSignal },
): Promise<CutoutResult> {
  const limit = remoteMaxBytes(opts.maxUploadMb);
  let upload: Blob = file;
  let name = file.name || "photo.jpg";
  let resized = false;
  const natural = bitmapSize(original);
  if (!remoteAcceptsType(file.type) || file.size > limit || Math.max(natural.w, natural.h) > Math.max(work.w, work.h)) {
    const c = makeCanvas(work.w, work.h);
    const ctx = ctx2d(c);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(original, 0, 0, c.width, c.height);
    upload = await canvasToBlob(c, "image/jpeg", 0.92);
    releaseCanvas(c);
    name = replaceExtension(name, "jpg");
    resized = file.size > limit;
    if (upload.size > limit) {
      throw new Error(`This photo is too big for AI removal (limit ${Math.round(limit / 1024 / 1024)} MB).`);
    }
  }
  const form = new FormData();
  form.append("image", upload, name);
  const res = await api<Blob>("/api/v1/ai/remove-background", { form, token: opts.token, signal: opts.signal });
  if (!(res instanceof Blob) || !res.type.startsWith("image/")) throw new Error("The AI didn't send back an image. Please try again.");

  const cut = await decodeImage(res);
  try {
    const size = bitmapSize(cut);
    const sameAspect = Math.abs(size.w / size.h - work.w / work.h) < 0.02;
    let blob: Blob = res;
    if (sameAspect && Math.max(size.w, size.h) < 0.7 * Math.max(work.w, work.h)) {
      // A small result (e.g. a preview-size cut-out): keep its edges, restore full-size detail from the original.
      const c = makeCanvas(work.w, work.h);
      const ctx = ctx2d(c);
      ctx.drawImage(original, 0, 0, work.w, work.h);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(cut, 0, 0, work.w, work.h);
      blob = await canvasToBlob(c, "image/png");
      releaseCanvas(c);
    }
    return { blob, bounds: measureBounds(cut, work), engine: "ai", resized };
  } finally {
    closeBitmap(cut);
  }
}
