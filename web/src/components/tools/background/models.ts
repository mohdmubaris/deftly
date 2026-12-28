/**
 * On-device background-removal models (all commercially usable; checked on the Hugging Face model cards).
 * - best:     onnx-community/ormbg-ONNX — Apache-2.0. People and clear subjects, 1024 × 1024.
 *             (BiRefNet lite can't run in browsers: it needs 17 storage buffers on WebGPU, where 16 is
 *             a common limit, and runs out of memory on WASM.)
 * - portrait: Xenova/modnet — Apache-2.0. Portrait matting (hair) at 512 px.
 * - fast:     MediaPipe DeepLab v3 + Magic Touch — Apache-2.0. Tiny, runs anywhere (also the fallback).
 * Model files download from the Hugging Face CDN at first use and are cached by the browser (Cache API).
 */

export type QualityId = "fast" | "portrait" | "best";

export interface ModelInfo {
  id: QualityId;
  label: string;
  hint: string;
  /** Hugging Face repo (transformers.js), or null for MediaPipe. */
  repo: string | null;
  licence: string;
  /** dtype per backend. */
  dtype: { webgpu: "fp32" | "fp16" | "q8"; wasm: "fp32" | "fp16" | "q8" };
  /** Approx. first-time download in MB per backend. */
  sizeMb: { webgpu: number; wasm: number };
}

export const MODELS: Record<QualityId, ModelInfo> = {
  best: {
    id: "best",
    label: "Best quality",
    hint: "Sharpest edges for people and clear subjects.",
    repo: "onnx-community/ormbg-ONNX",
    licence: "Apache-2.0",
    dtype: { webgpu: "fp16", wasm: "q8" },
    sizeMb: { webgpu: 88, wasm: 44 },
  },
  portrait: {
    id: "portrait",
    label: "People",
    hint: "Made for portraits — keeps fine hair. Small download.",
    repo: "Xenova/modnet",
    licence: "Apache-2.0",
    dtype: { webgpu: "fp32", wasm: "q8" },
    sizeMb: { webgpu: 26, wasm: 7 },
  },
  fast: {
    id: "fast",
    label: "Fast",
    hint: "Tiny and quick — works on older phones too.",
    repo: null,
    licence: "Apache-2.0",
    dtype: { webgpu: "fp32", wasm: "fp32" },
    sizeMb: { webgpu: 3, wasm: 3 },
  },
};

export const QUALITY_ORDER: QualityId[] = ["fast", "portrait", "best"];

/** Long edge of the matte we keep and refine (memory stays sane with 30 photos). */
export const MATTE_MAX = 2048;

/**
 * Default quality: the big model only once it's already saved in this browser (and WebGPU makes it
 * quick). A first visit starts with the 3 MB model instead of waiting on an 88 MB download.
 */
export async function defaultQuality(webgpu: boolean): Promise<QualityId> {
  if (!webgpu || typeof caches === "undefined") return "fast";
  try {
    const cache = await caches.open("transformers-cache");
    const saved = (await cache.keys()).some((r) => r.url.includes(MODELS.best.repo!) && r.url.endsWith(".onnx"));
    return saved ? "best" : "fast";
  } catch {
    return "fast";
  }
}

export const downloadSizeMb = (q: QualityId, webgpu: boolean) => MODELS[q].sizeMb[webgpu ? "webgpu" : "wasm"];

// ───────────── worker protocol ─────────────

export interface SegmentRequest {
  type: "segment";
  job: number;
  quality: Exclude<QualityId, "fast">;
  /** RGBA at matte resolution (transferred). */
  rgba: ArrayBuffer;
  w: number;
  h: number;
}

export type WorkerReply =
  | { type: "progress"; job: number; loaded: number; total: number }
  | { type: "stage"; job: number; stage: "model" | "working" }
  | { type: "result"; job: number; alpha: Float32Array; device: "webgpu" | "wasm" }
  | { type: "error"; job: number; message: string };
