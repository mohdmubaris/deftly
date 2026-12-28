import type { AVIFModule } from "@jsquash/avif/codec/enc/avif_enc.js";

/**
 * Single-thread AVIF encoder. We load the wasm module directly instead of "@jsquash/avif/encode",
 * because that entry also pulls in a multi-thread build whose worker imports itself, which makes
 * `next build` (Turbopack) hang. Threads need a cross-origin-isolated page, so it was never used here.
 */
let ready: Promise<AVIFModule> | null = null;

function load(): Promise<AVIFModule> {
  if (ready) return ready;
  const p = (async () => {
    const [{ default: factory }, { initEmscriptenModule }] = await Promise.all([import("@jsquash/avif/codec/enc/avif_enc.js"), import("@jsquash/avif/utils.js")]);
    return initEmscriptenModule(factory, undefined, { locateFile: (f: string) => `/vendor/jsquash/${f}` } as never);
  })();
  ready = p;
  p.catch(() => (ready = null)); // a failed download can be retried
  return p;
}

/** `quality` 0–100 on the AVIF scale. `data` is 8-bit RGBA. */
export async function encodeAvif(data: Uint8ClampedArray, width: number, height: number, quality: number, speed = 7): Promise<ArrayBuffer> {
  const [m, { defaultOptions }] = await Promise.all([load(), import("@jsquash/avif/meta.js")]);
  const out = m.encode(new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset, data.byteLength), width, height, { ...defaultOptions, quality, speed });
  if (!out) throw new Error("The AVIF encoder couldn't process this image.");
  return out.slice().buffer as ArrayBuffer;
}
