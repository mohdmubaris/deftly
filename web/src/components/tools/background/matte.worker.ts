/// <reference lib="webworker" />
/**
 * Runs the on-device segmentation models off the main thread (transformers.js / ONNX Runtime Web).
 * WebGPU when the browser has it, WASM otherwise. Nothing leaves the device: only model files are
 * downloaded (Hugging Face CDN, cached by the browser).
 */
import { refineMatte } from "./matte";
import { MODELS, type SegmentRequest, type WorkerReply } from "./models";

type Transformers = typeof import("@huggingface/transformers");
interface Loaded {
  model: Awaited<ReturnType<Transformers["AutoModel"]["from_pretrained"]>>;
  processor: Awaited<ReturnType<Transformers["AutoProcessor"]["from_pretrained"]>>;
  device: "webgpu" | "wasm";
}

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (msg: WorkerReply, transfer: Transferable[] = []) => ctx.postMessage(msg, transfer);

let lib: Promise<Transformers> | null = null;
const loaded = new Map<string, Promise<Loaded>>();

function transformers(): Promise<Transformers> {
  if (!lib) {
    lib = import("@huggingface/transformers").then((t) => {
      t.env.allowLocalModels = false;
      t.env.useBrowserCache = true;
      // Serve the ONNX Runtime wasm from our own origin (copied by scripts/copy-vendor.mjs) and load
      // it by URL, not as a blob: import, so the CSP stays strict.
      t.env.useWasmCache = false;
      const onnx = t.env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } };
      if (onnx.wasm) {
        const variant = "gpu" in navigator ? "ort-wasm-simd-threaded.asyncify" : "ort-wasm-simd-threaded";
        onnx.wasm.wasmPaths = { mjs: `${location.origin}/vendor/ort/${variant}.mjs`, wasm: `${location.origin}/vendor/ort/${variant}.wasm` };
        if (!ctx.crossOriginIsolated) onnx.wasm.numThreads = 1;
      }
      return t;
    });
    lib.catch(() => (lib = null));
  }
  return lib;
}

async function hasWebGpu(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

function load(quality: SegmentRequest["quality"], job: number, forceWasm: boolean): Promise<Loaded> {
  const key = `${quality}:${forceWasm ? "wasm" : "auto"}`;
  const hit = loaded.get(key);
  if (hit) return hit;
  const p = (async (): Promise<Loaded> => {
    const t = await transformers();
    const info = MODELS[quality];
    const device: Loaded["device"] = !forceWasm && (await hasWebGpu()) ? "webgpu" : "wasm";
    const files = new Map<string, { loaded: number; total: number }>();
    const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status !== "progress" || !p.file) return;
      files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
      let l = 0;
      let tot = 0;
      for (const f of files.values()) {
        l += f.loaded;
        tot += f.total;
      }
      post({ type: "progress", job, loaded: l, total: tot });
    };
    const [model, processor] = await Promise.all([
      t.AutoModel.from_pretrained(info.repo!, { device, dtype: info.dtype[device], progress_callback }),
      t.AutoProcessor.from_pretrained(info.repo!, { progress_callback }),
    ]);
    return { model, processor, device };
  })();
  loaded.set(key, p);
  p.catch(() => loaded.delete(key));
  return p;
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

async function segment(req: SegmentRequest, forceWasm: boolean) {
  const t = await transformers();
  post({ type: "stage", job: req.job, stage: "model" });
  const { model, processor, device } = await load(req.quality, req.job, forceWasm);
  post({ type: "stage", job: req.job, stage: "working" });

  const rgba = new Uint8ClampedArray(req.rgba);
  const n = req.w * req.h;
  const rgb = new Uint8ClampedArray(n * 3);
  for (let i = 0; i < n; i++) {
    rgb[i * 3] = rgba[i * 4];
    rgb[i * 3 + 1] = rgba[i * 4 + 1];
    rgb[i * 3 + 2] = rgba[i * 4 + 2];
  }
  const image = new t.RawImage(rgb, req.w, req.h, 3);
  const inputs = (await (processor as unknown as (img: unknown) => Promise<Record<string, unknown>>)(image)) as Record<string, unknown>;
  const session = (model as unknown as { sessions: Record<string, { inputNames: string[]; outputNames: string[] }> }).sessions.model;
  if (session && !session.inputNames.includes("pixel_values") && session.inputNames.length === 1) {
    inputs[session.inputNames[0]] = inputs.pixel_values;
  }
  const output = (await (model as unknown as (x: unknown) => Promise<Record<string, { data: Float32Array | Uint16Array; dims: number[]; to?: (t: string) => { data: Float32Array } }>>)(inputs)) as Record<
    string,
    { data: Float32Array | Uint16Array; dims: number[]; to?: (t: string) => { data: Float32Array } }
  >;
  const first = output[session?.outputNames?.[0] ?? Object.keys(output)[0]] ?? Object.values(output)[0];
  if (!first) throw new Error("The model returned no mask.");
  const dims = first.dims;
  const mh = dims[dims.length - 2];
  const mw = dims[dims.length - 1];
  const raw = first.data instanceof Float32Array ? first.data : first.to ? first.to("float32").data : Float32Array.from(first.data as ArrayLike<number>);
  const mask = new Float32Array(mw * mh);
  let outOfRange = false;
  for (let i = 0; i < mask.length; i++) {
    const v = raw[i];
    if (v < -1e-5 || v > 1 + 1e-5) outOfRange = true;
    mask[i] = v;
  }
  if (outOfRange) for (let i = 0; i < mask.length; i++) mask[i] = sigmoid(mask[i]);

  // Guided upsampling against the photo: crisp edges, soft hair.
  const alpha = refineMatte(mask, mw, mh, rgba, req.w, req.h, { eps: req.quality === "portrait" ? 4e-4 : 1e-3 });
  post({ type: "result", job: req.job, alpha, device }, [alpha.buffer]);
}

/** Models this GPU failed on: later photos go straight to WASM. */
const gpuFailed = new Set<string>();

ctx.onmessage = async (e: MessageEvent<SegmentRequest>) => {
  const req = e.data;
  if (req?.type !== "segment") return;
  try {
    await segment(req, gpuFailed.has(req.quality));
  } catch (err) {
    const message = (err as Error)?.message || "";
    if (/fetch|network|load|download|404|quota/i.test(message) || gpuFailed.has(req.quality) || !(await hasWebGpu())) {
      post({ type: "error", job: req.job, message });
      return;
    }
    // A WebGPU hiccup (unsupported op, lost device): retry on WASM and free the GPU copy.
    gpuFailed.add(req.quality);
    const broken = loaded.get(`${req.quality}:auto`);
    loaded.delete(`${req.quality}:auto`);
    void broken?.then((l) => (l.model as unknown as { dispose?: () => Promise<unknown> }).dispose?.()).catch(() => undefined);
    try {
      await segment(req, true);
    } catch (err2) {
      const msg = (err2 as Error)?.message || (err as Error)?.message || "";
      post({ type: "error", job: req.job, message: msg });
    }
  }
};
