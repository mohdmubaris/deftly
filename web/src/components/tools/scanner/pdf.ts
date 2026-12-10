"use client";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { fitToBudget } from "@/components/tools/compressor/budget";
import { canvasToBlob, loadImage } from "@/lib/client/files";
import type { Rotation } from "./logic";

/** Browser-only PDF helpers. Heavy libraries load on first use. */

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

export function loadPdfjs() {
  pdfjsPromise ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
    return m;
  });
  return pdfjsPromise;
}

export const loadPdfLib = () => import("pdf-lib");

/** Turns library errors into short, friendly sentences for toasts. */
export function friendlyError(e: unknown, fallback = "Something went wrong. Please try again."): string {
  const err = e as { name?: string; message?: string } | null;
  const name = err?.name ?? "";
  const msg = err?.message ?? "";
  if (name === "PasswordException" || name === "EncryptedPDFError" || /encrypt|password/i.test(msg))
    return "This PDF is password-protected. Unlock it first, then try again.";
  if (name === "InvalidPDFException" || /Invalid PDF|Failed to parse PDF|No PDF header/i.test(msg)) return "That file doesn't look like a valid PDF.";
  if (name === "AbortError") return "Cancelled.";
  if (/WinAnsi cannot encode/i.test(msg)) return "Some characters (like Arabic) can't be written with this PDF's built-in font.";
  if (/out of memory|allocation failed/i.test(msg)) return "This file is too big for your browser to process. Try a smaller one.";
  return msg && msg.length < 160 && !/^\w+Error:|at \w+ \(/.test(msg) ? msg : fallback;
}

export const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

export async function openPdfjs(file: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  // pdf.js transfers the buffer to its worker, so always give it a fresh copy.
  const data = new Uint8Array(await file.arrayBuffer());
  try {
    return await pdfjs.getDocument({
      data,
      // Fonts / JPEG 2000 decoders for unusual PDFs (static assets only — your file never leaves the browser).
      wasmUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/wasm/`,
      cMapUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/cmaps/`,
      standardFontDataUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/standard_fonts/`,
    }).promise;
  } catch (e) {
    throw new Error(friendlyError(e, "That PDF couldn't be opened."));
  }
}

/** Frees a document's worker-side resources (pdf.js v6: via its loading task). */
export function closePdf(doc: PDFDocumentProxy | null | undefined): Promise<void> {
  return doc ? doc.loadingTask.destroy().catch(() => undefined) : Promise.resolve();
}

/** Renders a page to a new canvas. `scale` is pixels per PDF point (1 = 72 dpi). */
export async function renderPage(page: PDFPageProxy, scale: number): Promise<HTMLCanvasElement> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  await page.render({ canvas, viewport }).promise;
  return canvas;
}

/** Scale so the page's long edge is about `edge` pixels. */
export function scaleForEdge(page: PDFPageProxy, edge: number) {
  const v = page.getViewport({ scale: 1 });
  return edge / Math.max(v.width, v.height);
}

/** Text of every page (in reading order as pdf.js reports it). */
export async function extractPdfText(file: Blob, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<string[]> {
  const doc = await openPdfjs(file);
  try {
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let s = "";
      for (const item of content.items) {
        if ("str" in item) s += item.str + (item.hasEOL ? "\n" : "");
      }
      pages.push(s.replace(/\n{3,}/g, "\n\n").trim());
      page.cleanup();
      onProgress?.(i / doc.numPages);
    }
    return pages;
  } finally {
    void closePdf(doc);
  }
}

export const toPdfBlob = (bytes: Uint8Array) => new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });

export interface CompressPdfOptions {
  /** JPEG quality 0..1 (ignored when targetBytes is set). */
  quality?: number;
  /** Render resolution. */
  dpi?: number;
  /** Aim for this total size (bytes); quality/resolution are searched per page. */
  targetBytes?: number;
  onProgress?: (p: number) => void;
  signal?: AbortSignal;
}

/**
 * Re-renders every page to a JPEG and rebuilds the PDF with pdf-lib. Great for scans and photo-heavy PDFs;
 * text stops being selectable. Pages keep their original size and orientation.
 */
export async function compressPdf(file: Blob, opts: CompressPdfOptions = {}): Promise<Blob> {
  const doc = await openPdfjs(file);
  const { PDFDocument } = await loadPdfLib();
  try {
    const out = await PDFDocument.create();
    const n = doc.numPages;
    const perPage = opts.targetBytes ? Math.max(15_000, (opts.targetBytes * 0.97 - 4_000) / n - 700) : null;
    for (let i = 1; i <= n; i++) {
      if (opts.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min((opts.dpi ?? 150) / 72, 2600 / Math.max(base.width, base.height));
      const canvas = await renderPage(page, scale);
      let jpg: Blob;
      if (perPage) {
        const cache = new Map<number, HTMLCanvasElement>([[1, canvas]]);
        const scaled = (s: number) => {
          let c = cache.get(s);
          if (!c) {
            c = document.createElement("canvas");
            c.width = Math.max(1, Math.round(canvas.width * s));
            c.height = Math.max(1, Math.round(canvas.height * s));
            const ctx = c.getContext("2d")!;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(canvas, 0, 0, c.width, c.height);
            cache.set(s, c);
          }
          return c;
        };
        const r = await fitToBudget((q, s) => canvasToBlob(scaled(s), "image/jpeg", q), perPage, {
          minQ: 0.3,
          maxQ: 0.85,
          steps: 4,
          scales: [1, 0.75, 0.56, 0.42],
          signal: opts.signal,
        });
        jpg = r.result;
        for (const c of cache.values()) c.width = c.height = 0;
      } else {
        jpg = await canvasToBlob(canvas, "image/jpeg", opts.quality ?? 0.7);
        canvas.width = canvas.height = 0;
      }
      const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      const p = out.addPage([base.width, base.height]);
      p.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
      page.cleanup();
      opts.onProgress?.(i / n);
    }
    return toPdfBlob(await out.save({ useObjectStreams: true }));
  } finally {
    void closePdf(doc);
  }
}

/** Decodes an image file (EXIF orientation applied by the browser). */
export async function decodeImage(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      /* fall back to <img> below */
    }
  }
  const img = await loadImage(file);
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(img.src) };
}

/**
 * Prepares a photo for a PDF page: applies rotation, caps resolution, bakes EXIF orientation in,
 * and returns JPEG bytes (PNG kept as PNG when untouched so screenshots stay crisp).
 */
export async function imageForPdf(file: File, rotation: Rotation, maxEdge = 3000): Promise<{ bytes: Uint8Array; kind: "jpg" | "png"; width: number; height: number }> {
  const isPng = file.type === "image/png";
  const img = await decodeImage(file);
  try {
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    if (isPng && rotation === 0 && scale === 1) {
      return { bytes: new Uint8Array(await file.arrayBuffer()), kind: "png", width: img.width, height: img.height };
    }
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const swap = rotation % 180 !== 0;
    const canvas = document.createElement("canvas");
    canvas.width = swap ? h : w;
    canvas.height = swap ? w : h;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.source, -w / 2, -h / 2, w, h);
    const blob = await canvasToBlob(canvas, isPng ? "image/png" : "image/jpeg", 0.9);
    const out = { bytes: new Uint8Array(await blob.arrayBuffer()), kind: (isPng ? "png" : "jpg") as "jpg" | "png", width: canvas.width, height: canvas.height };
    canvas.width = canvas.height = 0;
    return out;
  } finally {
    img.close();
  }
}

/** Downscales a canvas so its long edge ≤ maxEdge (returns the same canvas when already small). */
export function downscaleCanvas(src: HTMLCanvasElement, maxEdge: number): HTMLCanvasElement {
  const s = Math.min(1, maxEdge / Math.max(src.width, src.height));
  if (s === 1) return src;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * s));
  c.height = Math.max(1, Math.round(src.height * s));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]+,/, ""));
    r.onerror = () => reject(new Error("Couldn't read the image."));
    r.readAsDataURL(blob);
  });
}

export const baseName = (name: string) => name.replace(/\.[^./\\]+$/, "") || "document";
