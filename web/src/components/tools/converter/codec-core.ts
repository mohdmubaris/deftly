/**
 * Pixel encoders that run off the main thread (in codec.worker.ts) or, as a fallback, on it.
 * Heavy libraries are imported lazily; wasm files are served from /vendor/jsquash (scripts/copy-vendor.mjs).
 */
import { encodeGif, writeBmp } from "./writers";

export type TracePreset = "logo" | "illustration" | "photo";

export const TRACE_PRESETS: Record<TracePreset, { label: string; hint: string; options: Record<string, number | boolean> }> = {
  logo: {
    label: "Logo",
    hint: "Few flat colours, crisp edges",
    options: { numberofcolors: 6, colorsampling: 0, colorquantcycles: 3, pathomit: 8, ltres: 1, qtres: 1, blurradius: 0, strokewidth: 0, roundcoords: 1, rightangleenhance: true, mincolorratio: 0.002 },
  },
  illustration: {
    label: "Illustration",
    hint: "More colours, smooth curves",
    options: { numberofcolors: 24, colorsampling: 2, colorquantcycles: 3, pathomit: 4, ltres: 0.5, qtres: 0.5, blurradius: 1, blurdelta: 32, strokewidth: 0, roundcoords: 1 },
  },
  photo: {
    label: "Photo poster",
    hint: "Bold posterized look",
    options: { numberofcolors: 8, colorsampling: 2, colorquantcycles: 2, pathomit: 12, ltres: 1, qtres: 1, blurradius: 5, blurdelta: 64, strokewidth: 0, roundcoords: 1 },
  },
};

export type CodecRequest =
  | { op: "avif" | "webp"; width: number; height: number; data: Uint8ClampedArray; quality: number }
  | { op: "gif" | "bmp" | "tiff"; width: number; height: number; data: Uint8ClampedArray }
  | { op: "trace"; width: number; height: number; data: Uint8ClampedArray; preset: TracePreset };

export type CodecResult = ArrayBuffer | string;

type Utif = typeof import("utif2");
/** utif2 is CommonJS: take module.exports whichever way the bundler hands it over. */
export async function loadUtif(): Promise<Utif> {
  const mod = (await import("utif2")) as Utif & { default?: Utif };
  return mod.default ?? mod;
}

const wasmPath =(p: string) => `/vendor/jsquash/${p}`;
let avifReady: Promise<unknown> | null = null;
let webpReady: Promise<unknown> | null = null;

const own = (u: Uint8Array): ArrayBuffer => (u.byteOffset === 0 && u.byteLength === u.buffer.byteLength ? (u.buffer as ArrayBuffer) : (u.slice().buffer as ArrayBuffer));

export async function runCodec(req: CodecRequest): Promise<CodecResult> {
  const img = () => new ImageData(new Uint8ClampedArray(req.data.buffer as ArrayBuffer, req.data.byteOffset, req.data.byteLength), req.width, req.height);
  switch (req.op) {
    case "avif": {
      const m = await import("@jsquash/avif/encode");
      avifReady ??= m.init({ locateFile: wasmPath } as never);
      await avifReady;
      return m.default(img(), { quality: Math.round(req.quality * 0.9), speed: 7 });
    }
    case "webp": {
      const m = await import("@jsquash/webp/encode");
      webpReady ??= m.init({ locateFile: wasmPath } as never);
      await webpReady;
      return m.default(img(), { quality: req.quality });
    }
    case "gif":
      return own(encodeGif(req.data, req.width, req.height));
    case "bmp":
      return own(writeBmp(req.data, req.width, req.height));
    case "tiff": {
      const UTIF = await loadUtif();
      return UTIF.encodeImage(new Uint8Array(req.data.buffer, req.data.byteOffset, req.data.byteLength), req.width, req.height);
    }
    case "trace": {
      const ImageTracer = (await import("imagetracerjs")).default;
      const opts = { ...TRACE_PRESETS[req.preset].options, viewbox: true, desc: false };
      return ImageTracer.imagedataToSVG({ width: req.width, height: req.height, data: req.data }, opts);
    }
  }
}
