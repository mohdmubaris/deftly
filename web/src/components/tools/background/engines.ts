"use client";
import type { FilesetResolver, ImageSegmenter, InteractiveSegmenterLegacy } from "@mediapipe/tasks-vision";
import { api } from "@/lib/client/api";
import { canvasToBlob } from "@/lib/client/files";
import { replaceExtension } from "@/lib/utils/format";
import { bitmapSize, closeBitmap, ctx2d, decodeImage, makeCanvas, measureBounds, releaseCanvas, type Bitmap } from "./canvas";
import { fitWithin, remoteAcceptsType, remoteMaxBytes, type Size } from "./geometry";
import { boundsOf, coverage, excludedClassIndices, foregroundFromExcluded, orientToPoint, scaleBounds, type Bounds } from "./mask";
import { refineMatte } from "./matte";
import { MATTE_MAX, type QualityId, type SegmentRequest, type WorkerReply } from "./models";

export type EngineId = "ai" | "device";
export type Stage = "model" | "working" | "upload";
export interface Point {
  x: number;
  y: number;
}

/** The subject's alpha at matte resolution (long edge ≤ MATTE_MAX), 0..255. */
export interface Matte {
  w: number;
  h: number;
  alpha: Uint8Array;
}

export interface CutoutResult {
  /** Editable matte (on-device and plain AI cut-outs). */
  matte: Matte | null;
  /** A finished image that can't be re-matted (e.g. AI shadows baked in). */
  flat: Blob | null;
  /** Subject bounds in work-frame coordinates, or null when nothing was found. */
  bounds: Bounds | null;
  engine: EngineId;
  quality?: QualityId;
  /** True when the photo was shrunk to fit the AI upload limit. */
  resized?: boolean;
}

export interface Progress {
  loaded: number;
  total: number;
}

const toBytes = (a: Float32Array) => {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, a[i])) * 255);
  return out;
};

/** The photo's pixels at a given size. */
export function pixelsOf(src: Bitmap | HTMLCanvasElement, size: Size): Uint8ClampedArray<ArrayBuffer> {
  const c = makeCanvas(size.w, size.h);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Your browser couldn't create an image canvas.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, size.w, size.h);
  const data = ctx.getImageData(0, 0, size.w, size.h).data;
  releaseCanvas(c);
  return data;
}

function finishMatte(alpha: Float32Array, size: Size, work: Size): { matte: Matte; bounds: Bounds | null } {
  const b = boundsOf(alpha, size.w, size.h, 0.1);
  return { matte: { w: size.w, h: size.h, alpha: toBytes(alpha) }, bounds: b ? scaleBounds(b, work.w / size.w, work.h / size.h) : null };
}

// ───────────────────────────── transformers.js models (in a worker) ─────────────────────────────

let worker: Worker | null = null;
let jobSeq = 0;
const jobs = new Map<number, { resolve: (a: Float32Array) => void; reject: (e: Error) => void; onStage?: (s: Stage) => void; onProgress?: (p: Progress) => void }>();
const readyModels = new Set<QualityId>();

function getWorker(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./matte.worker.ts", import.meta.url), { type: "module", name: "snapdeft-matte" });
  w.onmessage = (e: MessageEvent<WorkerReply>) => {
    const msg = e.data;
    const job = jobs.get(msg.job);
    if (!job) return;
    if (msg.type === "progress") job.onProgress?.({ loaded: msg.loaded, total: msg.total });
    else if (msg.type === "stage") job.onStage?.(msg.stage);
    else if (msg.type === "result") {
      jobs.delete(msg.job);
      job.resolve(msg.alpha);
    } else if (msg.type === "error") {
      jobs.delete(msg.job);
      job.reject(new Error(msg.message));
    }
  };
  w.onerror = () => {
    for (const j of jobs.values()) j.reject(new Error("The on-device model stopped unexpectedly."));
    jobs.clear();
    w.terminate();
    if (worker === w) worker = null;
  };
  worker = w;
  return w;
}

function runModel(quality: Exclude<QualityId, "fast">, rgba: Uint8ClampedArray<ArrayBuffer>, size: Size, opts: { onStage?: (s: Stage) => void; onProgress?: (p: Progress) => void }): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const job = ++jobSeq;
    jobs.set(job, { resolve, reject, onStage: opts.onStage, onProgress: opts.onProgress });
    const msg: SegmentRequest = { type: "segment", job, quality, rgba: rgba.buffer, w: size.w, h: size.h };
    try {
      getWorker().postMessage(msg, [rgba.buffer]);
    } catch (e) {
      jobs.delete(job);
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

export const isModelReady = (q: QualityId) => readyModels.has(q);

/** True when the browser exposes WebGPU with a usable adapter. */
export async function detectWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

// ───────────────────────────── MediaPipe ("Fast", and tap-to-pick) ─────────────────────────────

const WASM_BASE = "/vendor/mediapipe-wasm";
const DEEPLAB_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite";
const MAGIC_TOUCH_MODEL = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite";
const SEG_MAX = 768;
const MIN_COVERAGE = 0.03;
const MAX_COVERAGE = 0.97;

type WasmFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

let fileset: Promise<WasmFileset> | null = null;
let deeplab: Promise<ImageSegmenter> | null = null;
let magic: Promise<InteractiveSegmenterLegacy> | null = null;
let cpuOnly = false;

const vision = () => import("@mediapipe/tasks-vision");

function loadFileset(): Promise<WasmFileset> {
  if (fileset) return fileset;
  const p = vision().then((m) => m.FilesetResolver.forVisionTasks(WASM_BASE));
  fileset = p;
  p.catch(() => (fileset = null));
  return p;
}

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
  const p = (async () => {
    const [{ ImageSegmenter }, fs] = await Promise.all([vision(), loadFileset()]);
    return withDelegate((o) =>
      ImageSegmenter.createFromOptions(fs, {
        baseOptions: { modelAssetPath: DEEPLAB_MODEL, delegate: o.delegate },
        canvas: o.canvas,
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      }),
    );
  })();
  deeplab = p;
  p.catch(() => (deeplab = null));
  return p;
}

function loadMagic(): Promise<InteractiveSegmenterLegacy> {
  if (magic) return magic;
  const p = (async () => {
    const [{ InteractiveSegmenterLegacy }, fs] = await Promise.all([vision(), loadFileset()]);
    return withDelegate((o) =>
      InteractiveSegmenterLegacy.createFromOptions(fs, {
        baseOptions: { modelAssetPath: MAGIC_TOUCH_MODEL, delegate: o.delegate },
        canvas: o.canvas,
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      }),
    );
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
    return { fg: orientToPoint(Float32Array.from(m.getAsFloat32Array()), m.width, m.height, p.x, p.y), w: m.width, h: m.height };
  } finally {
    res.close();
  }
}

async function mediapipeMask(original: Bitmap, work: Size, point: Point | undefined, onStage?: (s: Stage) => void): Promise<RawMask> {
  const segSize = fitWithin(work.w, work.h, SEG_MAX);
  const input = makeCanvas(segSize.w, segSize.h);
  ctx2d(input).drawImage(original, 0, 0, input.width, input.height);
  const atPoint = async (p: Point) => {
    onStage?.("model");
    const seg = await loadMagic();
    onStage?.("working");
    return segmentAtPoint(seg, input, p);
  };
  const run = async (): Promise<RawMask> => {
    if (point) return atPoint(point);
    onStage?.("model");
    const seg = await loadDeeplab();
    onStage?.("working");
    const r = segmentClasses(seg, input);
    const c = coverage(r.fg, 0.5);
    return c >= MIN_COVERAGE && c <= MAX_COVERAGE ? r : atPoint({ x: 0.5, y: 0.5 });
  };
  try {
    return await run();
  } catch (e) {
    if (cpuOnly) throw e;
    // A GPU hiccup (lost context, unsupported op): retry once on the CPU.
    cpuOnly = true;
    deeplab = null;
    magic = null;
    return await run();
  } finally {
    releaseCanvas(input);
  }
}

/**
 * Removes the background in the browser. Nothing leaves the device.
 * `point` (normalised 0..1) picks the subject explicitly (tap to choose, MediaPipe Magic Touch).
 */
export async function removeOnDevice(
  original: Bitmap,
  work: Size,
  opts: { quality: QualityId; point?: Point; onStage?: (s: Stage) => void; onProgress?: (p: Progress) => void },
): Promise<CutoutResult> {
  const size = fitWithin(work.w, work.h, MATTE_MAX);
  const rgba = pixelsOf(original, size);
  let alpha: Float32Array;
  let quality = opts.quality;
  try {
    if (quality === "fast" || opts.point) {
      quality = "fast";
      const m = await mediapipeMask(original, work, opts.point, opts.onStage);
      opts.onStage?.("working");
      alpha = refineMatte(m.fg, m.w, m.h, rgba, size.w, size.h);
    } else {
      alpha = await runModel(quality, new Uint8ClampedArray(rgba), size, { onStage: opts.onStage, onProgress: opts.onProgress });
      readyModels.add(quality);
    }
  } catch (e) {
    throw friendlyModelError(e);
  }
  return { ...finishMatte(alpha, size, work), flat: null, engine: "device", quality };
}

function friendlyModelError(e: unknown): Error {
  const msg = e instanceof Error ? e.message : "";
  if (/fetch|network|download/i.test(msg)) return new Error("Couldn't download the on-device model. Check your connection and try again 😅");
  if (/memory|allocate|oom/i.test(msg)) return new Error("This device ran out of memory 😅 Try the Fast model, or a smaller photo.");
  return new Error("On-device removal hit a snag in this browser 😅 Try the Fast model, or the latest Chrome, Edge, Safari or Firefox.");
}

// ───────────────────────────── ✦ AI (Plus) ─────────────────────────────

export type AiShadow = "none" | "soft" | "hard" | "floating";

export interface AiCapabilities {
  provider: "removebg" | "photoroom";
  shadows: boolean;
  relight: boolean;
}

/**
 * Sends one photo to POST /api/v1/ai/remove-background (only when the user pressed the button).
 * Photos over the limit, or in formats the endpoint doesn't take, are re-encoded as JPEG first.
 */
export async function removeWithAi(
  file: File,
  original: Bitmap,
  work: Size,
  opts: { maxUploadMb: number; token: (force?: boolean) => Promise<string | null>; signal?: AbortSignal; shadow: AiShadow; relight: boolean; batch: number },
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
    if (upload.size > limit) throw new Error(`This photo is too big for AI removal (limit ${Math.round(limit / 1024 / 1024)} MB).`);
  }
  const form = new FormData();
  form.append("image", upload, name);
  if (opts.shadow !== "none") form.append("shadow", opts.shadow);
  if (opts.relight) form.append("relight", "1");
  form.append("batch", String(Math.max(1, Math.round(opts.batch))));
  const res = await api<Blob>("/api/v1/ai/remove-background", { form, token: opts.token, signal: opts.signal });
  if (!(res instanceof Blob) || !res.type.startsWith("image/")) throw new Error("The AI didn't send back an image. Please try again.");

  const cut = await decodeImage(res);
  try {
    if (opts.shadow !== "none" || opts.relight) return { matte: null, flat: res, bounds: measureBounds(cut, work), engine: "ai", resized };
    const size = fitWithin(work.w, work.h, MATTE_MAX);
    const data = pixelsOf(cut, size);
    const alpha = new Float32Array(size.w * size.h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3] / 255;
    return { ...finishMatte(alpha, size, work), flat: null, engine: "ai", resized };
  } finally {
    closeBitmap(cut);
  }
}

/** What the configured AI provider can do (shadows / relighting need Photoroom). */
export async function aiCapabilities(): Promise<AiCapabilities | null> {
  try {
    return await api<AiCapabilities>("/api/v1/ai/remove-background");
  } catch {
    return null;
  }
}
