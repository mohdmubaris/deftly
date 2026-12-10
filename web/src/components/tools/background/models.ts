/**
 * On-device background-removal models (all commercially usable; checked on the Hugging Face model cards).
 * - best:     onnx-community/BiRefNet_lite-ONNX — MIT. General salient objects, 1024 × 1024.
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
    hint: "Sharpest edges on any subject — products, pets, people.",
    repo: "onnx-community/BiRefNet_lite-ONNX",
    licence: "MIT",
    dtype: { webgpu: "fp16", wasm: "fp32" },
    sizeMb: { webgpu: 115, wasm: 224 },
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

/** Default quality: the big model when WebGPU makes it quick, otherwise the small one. */
export const defaultQuality = (webgpu: boolean): QualityId => (webgpu ? "best" : "fast");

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
