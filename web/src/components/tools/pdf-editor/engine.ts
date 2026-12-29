"use client";
/**
 * PDF Studio browser engine: loads sources with pdf.js, renders pages, extracts text and search hits,
 * and flattens the annotation layer into a new PDF with pdf-lib on export. Everything runs locally.
 */
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import { canvasToBlob } from "@/lib/client/files";
import { closePdf, decodeImage, friendlyError, loadPdfjs, loadPdfLib, openPdfjs } from "@/components/tools/scanner/pdf";
import { baseToPdf, findAll, hexToRgb01, isMostlyRtl, normRot, paginate, rotatedBoxOrigin, shapePath, strokeToPath, wrapText, type Pt, type Rot } from "./logic";
import type { Annot, BoxAnnot, DocState, ImageAnnot, PageRef, TextAnnot } from "./model";
import { isIdentityLayout } from "./model";

export interface PageInfo {
  /** Crop box (PDF space) — base space is this box, origin top-left. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** Original /Rotate. */
  rotate: Rot;
}

export interface Source {
  id: string;
  name: string;
  bytes: Uint8Array;
  pdf: PDFDocumentProxy;
  pages: PageInfo[];
}

let seq = 0;
export const uid = (p = "x") => `${p}${Date.now().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Opens PDF bytes as a source (pdf.js gets its own copy of the bytes). */
export async function openSource(bytes: Uint8Array, name: string): Promise<Source> {
  const pdf = await openPdfjs(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }));
  const pages: PageInfo[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const p = await pdf.getPage(i);
    const [x0, y0, x1, y1] = p.view;
    pages.push({ x0, y0, w: x1 - x0, h: y1 - y0, rotate: normRot(p.rotate) });
  }
  return { id: uid("s"), name, bytes, pdf, pages };
}

export const closeSource = (s: Source) => closePdf(s.pdf);

export function pagesOf(src: Source): PageRef[] {
  return src.pages.map((_, index) => ({ id: uid("p"), src: src.id, index, rotate: 0 as Rot }));
}

/** Effective (displayed) rotation of a page. */
export const pageRot = (info: PageInfo, ref: PageRef): Rot => normRot(info.rotate + ref.rotate);

// ───────── Turning other files into PDF pages ─────────

async function decodeAny(file: Blob) {
  try {
    return await decodeImage(file);
  } catch (e) {
    if (!/heic|heif/i.test(file.type) && !(file instanceof File && /\.(heic|heif)$/i.test(file.name))) throw e;
    const { heicTo } = await import("heic-to/csp");
    const bmp = await heicTo({ blob: file, type: "bitmap" });
    return { source: bmp as CanvasImageSource, width: bmp.width, height: bmp.height, close: () => bmp.close() };
  }
}

/** An image as a one-page PDF (long edge 842 pt ≈ A4), JPEG-encoded unless it's a PNG. */
export async function imageToPdfBytes(file: Blob): Promise<Uint8Array> {
  const img = await decodeAny(file);
  try {
    const scale = Math.min(1, 3000 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d")!;
    const png = file.type === "image/png";
    if (!png) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.source, 0, 0, c.width, c.height);
    const blob = await canvasToBlob(c, png ? "image/png" : "image/jpeg", 0.9);
    c.width = c.height = 0;
    const { PDFDocument } = await loadPdfLib();
    const doc = await PDFDocument.create();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const embedded = png ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const k = 842 / Math.max(img.width, img.height);
    const w = img.width * k;
    const h = img.height * k;
    doc.addPage([w, h]).drawImage(embedded, { x: 0, y: 0, width: w, height: h });
    return await doc.save();
  } finally {
    img.close();
  }
}

export async function blankPdfBytes(w = 595.28, h = 841.89): Promise<Uint8Array> {
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.create();
  doc.addPage([w, h]);
  return doc.save();
}

/** Lays plain text out on A4 pages by drawing it to canvases (any script, incl. Arabic) → image PDF. */
export async function textToPdfBytes(text: string, title?: string): Promise<Uint8Array> {
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.create();
  const PX = 2.5; // canvas pixels per point
  const W = 595.28;
  const H = 841.89;
  const M = 56;
  const size = 11;
  const lh = size * 1.5;
  const font = `${size * PX}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Naskh Arabic", sans-serif`;
  const c = document.createElement("canvas");
  c.width = Math.round(W * PX);
  c.height = Math.round(H * PX);
  const ctx = c.getContext("2d")!;
  ctx.font = font;
  const body = (title ? `${title}\n\n` : "") + text;
  const lines = wrapText(body, (W - 2 * M) * PX, (s) => ctx.measureText(s).width);
  for (const chunk of paginate(lines, Math.floor((H - 2 * M) / lh))) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#111";
    ctx.font = font;
    ctx.textBaseline = "alphabetic";
    chunk.forEach((line, i) => {
      const rtl = isMostlyRtl(line);
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = rtl ? "right" : "left";
      ctx.fillText(line, (rtl ? W - M : M) * PX, (M + (i + 1) * lh - size * 0.35) * PX);
    });
    const jpg = await canvasToBlob(c, "image/jpeg", 0.88);
    const img = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
  }
  c.width = c.height = 0;
  return doc.save();
}

// ───────── Rendering ─────────

/** Max canvas pixels per page (keeps phones from running out of memory). */
const MAX_PIXELS = 12_000_000;

export interface RenderJob {
  promise: Promise<HTMLCanvasElement | null>;
  cancel: () => void;
}

/** Renders a page (display rotation) at `cssWidth` CSS px wide, sharp on high-DPI screens. */
export function renderToCanvas(src: Source, index: number, rot: Rot, cssWidth: number, canvas?: HTMLCanvasElement): RenderJob {
  let task: RenderTask | null = null;
  let cancelled = false;
  const promise = (async () => {
    const page: PDFPageProxy = await src.pdf.getPage(index + 1);
    if (cancelled) return null;
    const base = page.getViewport({ scale: 1, rotation: rot });
    const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2.5);
    let scale = (cssWidth / base.width) * dpr;
    const px = base.width * base.height * scale * scale;
    if (px > MAX_PIXELS) scale *= Math.sqrt(MAX_PIXELS / px);
    const viewport = page.getViewport({ scale, rotation: rot });
    const c = canvas ?? document.createElement("canvas");
    c.width = Math.max(1, Math.floor(viewport.width));
    c.height = Math.max(1, Math.floor(viewport.height));
    task = page.render({ canvas: c, viewport });
    try {
      await task.promise;
    } catch (e) {
      if ((e as Error)?.name === "RenderingCancelledException" || cancelled) return null;
      throw e;
    }
    return cancelled ? null : c;
  })();
  return {
    promise,
    cancel: () => {
      cancelled = true;
      task?.cancel();
    },
  };
}

// ───────── Text & search ─────────

export interface TextItemBox {
  str: string;
  /** Base-space box of the whole item. */
  x: number;
  y: number;
  w: number;
  h: number;
}

const textCache = new WeakMap<Source, Map<number, Promise<TextItemBox[]>>>();

/** Text items of a page with their base-space boxes (cached). */
export function pageTextItems(src: Source, index: number): Promise<TextItemBox[]> {
  let m = textCache.get(src);
  if (!m) textCache.set(src, (m = new Map()));
  let p = m.get(index);
  if (!p) {
    p = (async () => {
      const { Util } = await loadPdfjs();
      const page = await src.pdf.getPage(index + 1);
      const vp = page.getViewport({ scale: 1, rotation: 0 });
      const content = await page.getTextContent();
      const out: TextItemBox[] = [];
      for (const item of content.items) {
        if (!("str" in item) || !item.str) continue;
        const tx = Util.transform(vp.transform, item.transform);
        const fh = Math.hypot(tx[2], tx[3]) || Math.abs(item.height) || 10;
        out.push({ str: item.str, x: tx[4], y: tx[5] - fh, w: item.width || item.str.length * fh * 0.5, h: fh * 1.15 });
      }
      return out;
    })();
    m.set(index, p);
  }
  return p;
}

/** Plain text of a page (items joined; line breaks where pdf.js reports them). */
export async function pageText(src: Source, index: number): Promise<string> {
  const page = await src.pdf.getPage(index + 1);
  const content = await page.getTextContent();
  let s = "";
  for (const item of content.items) if ("str" in item) s += item.str + (item.hasEOL ? "\n" : "");
  return s.replace(/\n{3,}/g, "\n\n").trim();
}

export interface SearchHit {
  pageId: string;
  rects: { x: number; y: number; w: number; h: number }[];
}

/** Finds `query` in every page (within text items) and returns highlight rects in base space. */
export async function searchDoc(pages: PageRef[], sources: Map<string, Source>, query: string, signal?: AbortSignal): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  if (!query.trim()) return hits;
  for (const ref of pages) {
    if (signal?.aborted) break;
    const src = sources.get(ref.src);
    if (!src) continue;
    const items = await pageTextItems(src, ref.index);
    for (const it of items) {
      for (const [a, b] of findAll(it.str, query)) {
        const per = it.w / Math.max(1, it.str.length);
        hits.push({ pageId: ref.id, rects: [{ x: it.x + a * per, y: it.y, w: Math.max(2, (b - a) * per), h: it.h }] });
      }
    }
  }
  return hits;
}

// ───────── Text boxes & stamps as images ─────────

export const TEXT_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Naskh Arabic", sans-serif';
export const textPad = (size: number) => size * 0.3;
export const textLineHeight = (size: number) => size * 1.3;

let measureCtx: CanvasRenderingContext2D | null = null;
/** Size (points) of a text box for the given text. */
export function measureTextBox(text: string, size: number, bold?: boolean): { w: number; h: number } {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  const lines = text.split("\n");
  let max = 0;
  if (measureCtx) {
    measureCtx.font = `${bold ? 700 : 400} ${size}px ${TEXT_FONT}`;
    for (const l of lines) max = Math.max(max, measureCtx.measureText(l).width);
  } else max = Math.max(...lines.map((l) => l.length)) * size * 0.55;
  return { w: Math.max(size, max) + 2 * textPad(size), h: lines.length * textLineHeight(size) + 2 * textPad(size) };
}

/** Renders a text annotation to a transparent PNG (so every script works in the exported PDF). */
async function textAnnotPng(a: TextAnnot, pxPerPt = 4): Promise<Uint8Array> {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(a.w * pxPerPt));
  c.height = Math.max(1, Math.ceil(a.h * pxPerPt));
  const ctx = c.getContext("2d")!;
  // The box may have been scaled after typing: fit the text to the box.
  const natural = measureTextBox(a.text, a.size, a.bold);
  const k = Math.min(a.w / natural.w, a.h / natural.h) || 1;
  ctx.scale(pxPerPt * k, pxPerPt * k);
  ctx.font = `${a.bold ? 700 : 400} ${a.size}px ${TEXT_FONT}`;
  ctx.fillStyle = a.color;
  ctx.textBaseline = "alphabetic";
  const pad = textPad(a.size);
  const lh = textLineHeight(a.size);
  a.text.split("\n").forEach((line, i) => {
    const rtl = isMostlyRtl(line);
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = rtl ? "right" : "left";
    ctx.fillText(line, rtl ? natural.w - pad : pad, pad + i * lh + a.size * 1.02);
  });
  const blob = await canvasToBlob(c, "image/png");
  c.width = c.height = 0;
  return new Uint8Array(await blob.arrayBuffer());
}

export interface MadeImage {
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

async function canvasImage(c: HTMLCanvasElement): Promise<MadeImage> {
  const blob = await canvasToBlob(c, "image/png");
  return { blob, url: URL.createObjectURL(blob), width: c.width, height: c.height };
}

/** A rubber-stamp style image ("APPROVED", a date…), transparent PNG. */
export async function makeStamp(label: string, color = "#c8102e", sub?: string): Promise<MadeImage> {
  const px = 64;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d")!;
  const font = `800 ${px}px ${TEXT_FONT}`;
  const subFont = `600 ${px * 0.42}px ${TEXT_FONT}`;
  ctx.font = font;
  const w1 = ctx.measureText(label).width;
  ctx.font = subFont;
  const w2 = sub ? ctx.measureText(sub).width : 0;
  const pad = px * 0.45;
  c.width = Math.ceil(Math.max(w1, w2) + pad * 2 + 12);
  c.height = Math.ceil(px * (sub ? 1.75 : 1.25) + pad * 1.2);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 7;
  const r = 22;
  const x = 6;
  const y = 6;
  const w = c.width - 12;
  const h = c.height - 12;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font;
  ctx.fillText(label, c.width / 2, sub ? c.height * 0.4 : c.height / 2 + 2);
  if (sub) {
    ctx.font = subFont;
    ctx.fillText(sub, c.width / 2, c.height * 0.74);
  }
  return canvasImage(c);
}

// ───────── Forms ─────────

export type FieldKind = "text" | "checkbox" | "dropdown" | "optionlist" | "radio";
export interface FormField {
  name: string;
  label: string;
  kind: FieldKind;
  options?: string[];
  multiline?: boolean;
  readOnly?: boolean;
}
export type FieldValue = string | boolean;

export async function readFormFields(bytes: Uint8Array): Promise<{ fields: FormField[]; values: Record<string, FieldValue> }> {
  const lib = await loadPdfLib();
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFName, PDFString, PDFHexString } = lib;
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const fields: FormField[] = [];
  const values: Record<string, FieldValue> = {};
  for (const f of pdf.getForm().getFields()) {
    const name = f.getName();
    const tu = f.acroField.dict.lookup(PDFName.of("TU"));
    const tip = tu instanceof PDFString || tu instanceof PDFHexString ? tu.decodeText().trim() : "";
    const label = (tip || name.replace(/[_.\[\]]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim() || name).slice(0, 200);
    const readOnly = f.isReadOnly();
    if (f instanceof PDFTextField) {
      fields.push({ name, label, kind: "text", multiline: f.isMultiline(), readOnly });
      values[name] = f.getText() ?? "";
    } else if (f instanceof PDFCheckBox) {
      fields.push({ name, label, kind: "checkbox", readOnly });
      values[name] = f.isChecked();
    } else if (f instanceof PDFDropdown || f instanceof PDFOptionList) {
      fields.push({ name, label, kind: f instanceof PDFDropdown ? "dropdown" : "optionlist", options: f.getOptions(), readOnly });
      values[name] = f.getSelected()[0] ?? "";
    } else if (f instanceof PDFRadioGroup) {
      fields.push({ name, label, kind: "radio", options: f.getOptions(), readOnly });
      values[name] = f.getSelected() ?? "";
    }
  }
  return { fields, values };
}

type PdfLib = Awaited<ReturnType<typeof loadPdfLib>>;
type LibDoc = Awaited<ReturnType<PdfLib["PDFDocument"]["load"]>>;

function applyForm(lib: PdfLib, pdf: LibDoc, fields: FormField[], values: Record<string, FieldValue>, flatten: boolean) {
  const form = pdf.getForm();
  for (const f of fields) {
    if (f.readOnly || !(f.name in values)) continue;
    const v = values[f.name];
    try {
      const field = form.getField(f.name);
      if (field instanceof lib.PDFTextField) field.setText(String(v ?? ""));
      else if (field instanceof lib.PDFCheckBox) (v ? field.check() : field.uncheck());
      else if ((field instanceof lib.PDFDropdown || field instanceof lib.PDFOptionList || field instanceof lib.PDFRadioGroup) && typeof v === "string") {
        if (v) field.select(v);
        else if (!(field instanceof lib.PDFRadioGroup)) field.clear();
      }
    } catch {
      /* a broken field shouldn't stop the export */
    }
  }
  if (flatten) form.flatten();
}

// ───────── Export ─────────

export interface ExportOptions {
  forms?: { src: string; fields: FormField[]; values: Record<string, FieldValue>; flatten: boolean; dirty: boolean };
  /** Only these pages (ids), e.g. for extract/split. Default: all. */
  only?: string[];
  onProgress?: (p: number) => void;
}

/** Rasterises a page with its redaction boxes burned in, so covered text/images are really removed. */
async function redactedPageJpeg(src: Source, index: number, boxes: { x: number; y: number; w: number; h: number }[]): Promise<Uint8Array> {
  const page = await src.pdf.getPage(index + 1);
  const base = page.getViewport({ scale: 1, rotation: 0 });
  const scale = Math.min(200 / 72, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
  const viewport = page.getViewport({ scale, rotation: 0 });
  const c = document.createElement("canvas");
  c.width = Math.floor(viewport.width);
  c.height = Math.floor(viewport.height);
  await page.render({ canvas: c, viewport }).promise;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  for (const b of boxes) ctx.fillRect(b.x * scale, b.y * scale, b.w * scale, b.h * scale);
  const blob = await canvasToBlob(c, "image/jpeg", 0.9);
  c.width = c.height = 0;
  return new Uint8Array(await blob.arrayBuffer());
}

const boxOf = (a: Pt, b: Pt) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });

/** Builds the final PDF: page order/rotation, filled forms and the flattened annotation layer. */
export async function exportPdf(state: DocState, sources: Map<string, Source>, opts: ExportOptions = {}): Promise<Uint8Array> {
  const lib = await loadPdfLib();
  const { PDFDocument, degrees, rgb, BlendMode, LineCapStyle } = lib;
  const pages = opts.only ? state.pages.filter((p) => opts.only!.includes(p.id)) : state.pages;
  if (!pages.length) throw new Error("There are no pages to save.");

  const loaded = new Map<string, LibDoc>();
  const load = async (id: string) => {
    let d = loaded.get(id);
    if (!d) {
      const s = sources.get(id);
      if (!s) throw new Error("A page's source file is missing.");
      d = await PDFDocument.load(s.bytes, { ignoreEncryption: true, updateMetadata: false });
      const f = opts.forms;
      // Copied pages lose the document's form, so values are baked in when pages are rearranged.
      if (f && f.src === id && (f.dirty || f.flatten)) applyForm(lib, d, f.fields, f.values, f.flatten);
      loaded.set(id, d);
    }
    return d;
  };

  const first = pages[0].src;
  const firstSrc = sources.get(first)!;
  const inPlace = !opts.only && isIdentityLayout(pages, first, firstSrc.pages.length) && !pages.some((p) => (state.annots[p.id] ?? []).some((a) => a.kind === "redact"));
  let out: LibDoc;
  if (inPlace) {
    out = await PDFDocument.load(firstSrc.bytes, { ignoreEncryption: true, updateMetadata: false });
    const f = opts.forms;
    if (f && f.src === first && (f.dirty || f.flatten)) applyForm(lib, out, f.fields, f.values, f.flatten);
  } else {
    out = await PDFDocument.create();
  }

  const imgCache = new Map<string, Awaited<ReturnType<LibDoc["embedPng"]>>>();
  const embedImage = async (a: ImageAnnot) => {
    let e = imgCache.get(a.src);
    if (!e) {
      const bytes = new Uint8Array(await (await fetch(a.src)).arrayBuffer());
      e = a.mime === "image/jpeg" ? await out.embedJpg(bytes) : await out.embedPng(bytes);
      imgCache.set(a.src, e);
    }
    return e;
  };

  for (let i = 0; i < pages.length; i++) {
    const ref = pages[i];
    const src = sources.get(ref.src);
    if (!src) throw new Error("A page's source file is missing.");
    const info = src.pages[ref.index];
    const annots = state.annots[ref.id] ?? [];
    const redactions = annots.filter((a): a is BoxAnnot => a.kind === "redact").map((a) => boxOf(a.a, a.b));
    let page: ReturnType<LibDoc["getPage"]>;
    if (inPlace) page = out.getPage(i);
    else if (redactions.length) {
      const jpg = await out.embedJpg(await redactedPageJpeg(src, ref.index, redactions));
      page = out.addPage([info.w, info.h]);
      page.drawImage(jpg, { x: 0, y: 0, width: info.w, height: info.h });
    } else {
      const [copied] = await out.copyPages(await load(ref.src), [ref.index]);
      page = out.addPage(copied);
    }
    // Base space for drawing: the crop box (a rasterised page starts at 0,0).
    const box = redactions.length && !inPlace ? { x0: 0, y0: 0, w: info.w, h: info.h } : (() => {
      const cb = page.getCropBox();
      return { x0: cb.x, y0: cb.y, w: cb.width, h: cb.height };
    })();
    page.setRotation(degrees(normRot(info.rotate + ref.rotate)));

    for (const a of annots) {
      const col = (hex: string) => rgb(...hexToRgb01(hex));
      switch (a.kind) {
        case "ink":
          page.drawSvgPath(strokeToPath(a.points), {
            x: box.x0,
            y: box.y0 + box.h,
            borderColor: col(a.color),
            borderWidth: a.width,
            borderOpacity: a.highlight ? 0.4 : 1,
            borderLineCap: LineCapStyle.Round,
            blendMode: a.highlight ? BlendMode.Multiply : undefined,
          });
          break;
        case "shape":
          page.drawSvgPath(shapePath(a.shape, a.a, a.b, a.width), {
            x: box.x0,
            y: box.y0 + box.h,
            borderColor: col(a.color),
            borderWidth: a.width,
            borderLineCap: LineCapStyle.Round,
          });
          break;
        case "whiteout":
        case "redact": {
          const b = boxOf(a.a, a.b);
          const p = baseToPdf({ x: b.x, y: b.y + b.h }, box);
          page.drawRectangle({ x: p.x, y: p.y, width: b.w, height: b.h, color: a.kind === "redact" ? rgb(0, 0, 0) : rgb(1, 1, 1) });
          break;
        }
        case "image":
        case "text": {
          const img = a.kind === "image" ? await embedImage(a) : await out.embedPng(await textAnnotPng(a));
          const o = rotatedBoxOrigin(baseToPdf(a.c, box), a.w, a.h, a.rot);
          page.drawImage(img, { x: o.x, y: o.y, width: a.w, height: a.h, rotate: degrees(a.rot) });
          break;
        }
      }
    }
    opts.onProgress?.((i + 1) / pages.length);
  }
  out.setProducer("Snapdeft PDF Studio");
  out.setModificationDate(new Date());
  try {
    return await out.save({ useObjectStreams: true });
  } catch (e) {
    throw new Error(friendlyError(e, "Couldn't save the PDF."));
  }
}

/** Ids of annotations that will be flattened (for the "what changes" summary). */
export const countAnnots = (d: DocState) => Object.values(d.annots).reduce((n, l) => n + l.length, 0);

export function annotIsUpright(a: Annot): a is TextAnnot | ImageAnnot {
  return a.kind === "text" || a.kind === "image";
}
