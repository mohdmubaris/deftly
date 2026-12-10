"use client";
/** Barcode decoding: the browser's native BarcodeDetector when present, else @zxing/library. */

export interface Detected {
  text: string;
  format: string;
}

interface NativeDetector {
  detect(source: CanvasImageSource | ImageBitmap): Promise<{ rawValue: string; format: string }[]>;
}
interface NativeDetectorCtor {
  new (opts?: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
}

const WANTED = ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "data_matrix", "pdf417", "aztec"];

let nativePromise: Promise<NativeDetector | null> | null = null;
function native(): Promise<NativeDetector | null> {
  nativePromise ??= (async () => {
    const Ctor = (globalThis as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector;
    if (!Ctor) return null;
    try {
      const supported = await Ctor.getSupportedFormats();
      const formats = WANTED.filter((f) => supported.includes(f));
      return formats.length ? new Ctor({ formats }) : null;
    } catch {
      return null;
    }
  })();
  return nativePromise;
}

type Zx = typeof import("@zxing/library");
let zxPromise: Promise<{ zx: Zx; reader: InstanceType<Zx["MultiFormatReader"]> }> | null = null;
function zxing() {
  zxPromise ??= import("@zxing/library").then((zx) => {
    const reader = new zx.MultiFormatReader();
    const hints = new Map();
    hints.set(zx.DecodeHintType.TRY_HARDER, true);
    reader.setHints(hints);
    return { zx, reader };
  });
  return zxPromise;
}

let scratch: HTMLCanvasElement | null = null;

/** Draws the source to a (downscaled) canvas — zxing needs pixels. */
function toCanvas(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, maxSide = 1280) {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!w || !h) return null;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  scratch ??= document.createElement("canvas");
  scratch.width = Math.round(w * scale);
  scratch.height = Math.round(h * scale);
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, scratch.width, scratch.height);
  return scratch;
}

async function decodeZxing(canvas: HTMLCanvasElement): Promise<Detected | null> {
  const { zx, reader } = await zxing();
  const attempt = (invert: boolean) => {
    try {
      let src: import("@zxing/library").LuminanceSource = new zx.HTMLCanvasElementLuminanceSource(canvas);
      if (invert) src = src.invert();
      const r = reader.decodeWithState(new zx.BinaryBitmap(new zx.HybridBinarizer(src)));
      return { text: r.getText(), format: String(zx.BarcodeFormat[r.getBarcodeFormat()]).toLowerCase() };
    } catch {
      return null;
    }
  };
  return attempt(false) ?? attempt(true);
}

/** Tries to read one code from a video frame or image. Resolves null when nothing is found. */
export async function decodeFrom(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): Promise<Detected | null> {
  const det = await native();
  if (det) {
    try {
      const found = await det.detect(source);
      if (found[0]?.rawValue) return { text: found[0].rawValue, format: found[0].format };
    } catch {
      /* fall through to zxing */
    }
  }
  const canvas = toCanvas(source);
  return canvas ? decodeZxing(canvas) : null;
}

export const hasNativeDetector = async () => Boolean(await native());

export const FORMAT_LABEL = (f: string) =>
  ({ qr_code: "QR code", ean_13: "EAN-13", ean_8: "EAN-8", upc_a: "UPC-A", upc_e: "UPC-E", code_128: "Code 128", code_39: "Code 39", data_matrix: "Data Matrix", pdf_417: "PDF417", pdf417: "PDF417", aztec: "Aztec", itf: "ITF", created: "QR code" })[f] ?? f.replace(/_/g, " ").toUpperCase();
