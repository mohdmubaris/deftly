"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { closePdf, decodeImage, openPdfjs } from "@/components/tools/scanner/pdf";
import { loadImage } from "@/lib/client/files";
import { loadUtif } from "./codec-core";
import { detectFormat, sizeSvg, svgRasterSize, type InFormat } from "./formats";
import { readIcoDirectory } from "./writers";

/** Browser-side decoding for every input the converter accepts. Nothing leaves the device. */

export interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

export async function readHead(file: Blob, n = 64): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, n).arrayBuffer());
}

export async function probeFormat(file: File): Promise<InFormat | null> {
  try {
    return detectFormat(file, await readHead(file));
  } catch {
    return detectFormat(file);
  }
}

function canvasDecoded(c: HTMLCanvasElement): Decoded {
  return { source: c, width: c.width, height: c.height, close: () => void (c.width = c.height = 0) };
}

async function decodeTiff(file: Blob): Promise<Decoded> {
  const UTIF = await loadUtif();
  const buf = await file.arrayBuffer();
  const ifds = UTIF.decode(buf);
  const page = ifds[0]; // first page of multi-page TIFFs
  if (!page) throw new Error("This TIFF has no image inside.");
  UTIF.decodeImage(buf, page);
  const rgba = UTIF.toRGBA8(page);
  const c = document.createElement("canvas");
  c.width = page.width;
  c.height = page.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, rgba.byteLength), page.width, page.height), 0, 0);
  return canvasDecoded(c);
}

async function decodeHeic(file: Blob): Promise<Decoded> {
  try {
    return await decodeImage(file); // Safari decodes HEIC natively.
  } catch {
    /* fall through to the wasm decoder */
  }
  const { heicTo } = await import("heic-to/csp");
  const bmp = await heicTo({ blob: file, type: "bitmap" });
  return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
}

async function decodeSvg(file: Blob): Promise<Decoded> {
  const text = await file.text();
  const { width, height } = svgRasterSize(text);
  const blob = new Blob([sizeSvg(text, width, height)], { type: "image/svg+xml" });
  const img = await loadImage(blob);
  try {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    c.getContext("2d")!.drawImage(img, 0, 0, width, height);
    return canvasDecoded(c);
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

async function decodeIco(file: Blob): Promise<Decoded> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = readIcoDirectory(bytes).sort((a, b) => b.width - a.width);
  for (const e of entries.filter((x) => x.png)) {
    try {
      return await decodeImage(new Blob([bytes.slice(e.offset, e.offset + e.length)], { type: "image/png" }));
    } catch {
      /* try the next size */
    }
  }
  return decodeImage(file); // BMP-style icons: let the browser try.
}

export interface PdfSource {
  pages: number;
  render: (page: number, dpi: number, maxEdge?: number) => Promise<Decoded>;
  close: () => void;
}

export async function openPdfSource(file: Blob): Promise<PdfSource> {
  const doc: PDFDocumentProxy = await openPdfjs(file);
  return {
    pages: doc.numPages,
    render: async (n, dpi, maxEdge = 6000) => {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(dpi / 72, maxEdge / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.floor(viewport.width));
      c.height = Math.max(1, Math.floor(viewport.height));
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvas: c, viewport }).promise;
      page.cleanup();
      return canvasDecoded(c);
    },
    close: () => void closePdf(doc),
  };
}

/** Decodes any supported still-image format (PDFs go through openPdfSource). GIFs give their first frame. */
export async function decodeAny(file: Blob, fmt: InFormat | null): Promise<Decoded> {
  switch (fmt) {
    case "tiff":
      return decodeTiff(file);
    case "heic":
      return decodeHeic(file);
    case "svg":
      return decodeSvg(file);
    case "ico":
      return decodeIco(file);
    case "pdf":
      throw new Error("Open PDFs with openPdfSource.");
    default:
      try {
        return await decodeImage(file);
      } catch (e) {
        throw new Error(fmt === "avif" ? "This browser can't open AVIF. Try a recent Chrome, Edge, Firefox or Safari." : ((e as Error).message || "This image can't be opened in this browser."));
      }
  }
}

/** Small preview image (object URL) + original size, for the queue. */
export async function makeThumb(file: File, fmt: InFormat | null, edge = 240): Promise<{ url: string; width: number; height: number; pages?: number }> {
  let d: Decoded;
  let pages: number | undefined;
  let pdf: PdfSource | null = null;
  if (fmt === "pdf") {
    pdf = await openPdfSource(file);
    pages = pdf.pages;
    d = await pdf.render(1, 72, edge * 2);
  } else d = await decodeAny(file, fmt);
  try {
    const s = Math.min(1, edge / Math.max(d.width, d.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(d.width * s));
    c.height = Math.max(1, Math.round(d.height * s));
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(d.source, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("thumb"))), "image/webp", 0.8));
    c.width = c.height = 0;
    return { url: URL.createObjectURL(blob), width: d.width, height: d.height, pages };
  } finally {
    d.close();
    pdf?.close();
  }
}
