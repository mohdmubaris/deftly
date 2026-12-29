"use client";
import { Archive, ArrowRightLeft, Download, FileText, ImagePlus, RotateCw, Share2, ShieldCheck } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BatchCounter, QueueRow, type QueueStatus } from "@/components/tools/batch/queue";
import { canShareFiles, shareFiles, toFile } from "@/components/tools/batch/share";
import { usePasteFiles } from "@/components/tools/batch/use-paste";
import { uniqueNames } from "@/components/tools/compressor/logic";
import { zipBlobs } from "@/components/tools/compressor/media";
import { Busy } from "@/components/tools/scanner/common";
import { friendlyError } from "@/components/tools/scanner/pdf";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Input } from "@/components/ui/field";
import { deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { formatBytes } from "@/lib/utils/format";
import { MAX_BATCH, poolSize, runPool, takeUpTo } from "@/lib/utils/pool";
import { disposeCodec } from "./codec-client";
import { decodeAny, makeThumb, openPdfSource, probeFormat, type Decoded } from "./decode";
import { DEFAULT_EDIT, orientedSize, outputSize, renameOutput, type EditOptions, type Rotation } from "./edit";
import { EditTabs, FormatPicker, type ConvertSettings } from "./edit-panel";
import { ACCEPT, IN_LABELS, looksSupported, OUT_FORMATS, parsePageRange, type InFormat } from "./formats";
import { LivePreview, type PreviewData } from "./preview";
import { buildPdf, encodeCanvas, orient, pdfPart, renderEdited, shrink, type PdfPart } from "./render";

interface Output {
  blob: Blob;
  url: string;
  name: string;
  w: number;
  h: number;
}

interface Item {
  id: string;
  file: File;
  fmt: InFormat | null;
  thumb?: string;
  width?: number;
  height?: number;
  pages?: number;
  pageSpec: string;
  /** Per-file extra rotation on top of the batch settings. */
  rotate: Rotation;
  status: QueueStatus;
  progress: number;
  outputs: Output[];
  note?: string;
  error?: string;
}

let seq = 0;

const DEFAULT_SETTINGS: ConvertSettings = {
  format: "jpeg",
  edit: DEFAULT_EDIT,
  icoSizes: [16, 32, 48, 256],
  trace: "logo",
  pdfMode: "combine",
  pdfSize: "a4",
  pdfMargin: 10,
  pdfDpi: 150,
};

const toBlob = (c: HTMLCanvasElement, type = "image/png", q?: number) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("preview"))), type, q));

async function decodedToBlob(d: Decoded): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = d.width;
  c.height = d.height;
  c.getContext("2d")!.drawImage(d.source, 0, 0);
  try {
    return await toBlob(c);
  } finally {
    c.width = c.height = 0;
  }
}

const withRotation = (e: EditOptions, extra: Rotation): EditOptions => ({ ...e, rotate: ((e.rotate + extra) % 360) as Rotation });

export function ConverterTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [s, setS] = useState<ConvertSettings>(DEFAULT_SETTINGS);
  const [running, setRunning] = useState(false);
  const [overall, setOverall] = useState(0);
  const [bundle, setBundle] = useState<Output | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [cropping, setCropping] = useState(false);
  const urls = useRef(new Set<string>());
  const abortRef = useRef<AbortController | null>(null);
  const pdfParts = useRef(new Map<string, PdfPart[]>());

  // /convert/* pages link here with ?to=jpg etc.
  useEffect(() => {
    const to = new URLSearchParams(window.location.search).get("to");
    const format = to ? (Object.keys(OUT_FORMATS) as ConvertSettings["format"][]).find((f) => f === to || OUT_FORMATS[f].ext === to) : undefined;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the page address
    if (format) setS((cur) => ({ ...cur, format }));
  }, []);

  const track = useCallback((b: Blob) => {
    const u = URL.createObjectURL(b);
    urls.current.add(u);
    return u;
  }, []);

  useEffect(() => {
    const bag = urls.current;
    return () => {
      abortRef.current?.abort();
      bag.forEach((u) => URL.revokeObjectURL(u));
      disposeCodec();
    };
  }, []);

  const patch = (id: string, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...p } : i)));

  /** Settings changed → earlier results no longer match. */
  const markStale = () => {
    setBundle(null);
    setItems((cur) => cur.map((i) => (i.status === "done" || i.status === "error" || i.status === "canceled" ? { ...i, status: "queued", progress: 0, outputs: [], error: undefined, note: undefined } : i)));
  };

  const set = (p: Partial<ConvertSettings>) => {
    setS((cur) => ({ ...cur, ...p }));
    markStale();
  };

  /* ------------------------------- adding files ------------------------------- */

  const add = async (files: File[]) => {
    if (running) return void toast.message("Hang on — finishing this batch first.");
    const usable = files.filter(looksSupported);
    if (usable.length < files.length) toast.error("Some files were skipped", { description: "Only images and PDFs can be converted." });
    const { accepted, rejected } = takeUpTo(items.length, usable, MAX_BATCH);
    if (rejected) toast.message(`Up to ${MAX_BATCH} files at once`, { description: `${rejected} file${rejected === 1 ? " wasn't" : "s weren't"} added. Convert these first, then add more.` });
    if (!accepted.length) return;
    const fresh: Item[] = accepted.map((file) => ({ id: `cv${++seq}`, file, fmt: null, pageSpec: "all", rotate: 0, status: "queued", progress: 0, outputs: [] }));
    setItems((cur) => [...cur, ...fresh]);
    setBundle(null);
    haptic("tick");
    // Format + thumbnail, two at a time.
    await runPool(fresh, 2, async (it) => {
      const fmt = await probeFormat(it.file);
      patch(it.id, { fmt });
      try {
        const t = await makeThumb(it.file, fmt);
        urls.current.add(t.url);
        patch(it.id, { thumb: t.url, width: fmt === "pdf" ? undefined : t.width, height: fmt === "pdf" ? undefined : t.height, pages: t.pages });
      } catch (e) {
        patch(it.id, { note: fmt === "heic" ? "No preview — we'll still try to convert it." : friendlyError(e, "Couldn't preview this file.") });
      }
    });
  };

  usePasteFiles((f) => void add(f), !running);

  const remove = (id: string) => {
    setItems((cur) => cur.filter((i) => i.id !== id));
    pdfParts.current.delete(id);
    setBundle(null);
  };

  /* -------------------------------- live preview ------------------------------ */

  const first = items[0];
  const firstKey = first && first.fmt ? `${first.id}:${first.fmt}:${first.fmt === "pdf" ? first.pageSpec : ""}` : "";
  const srcRef = useRef<{ key: string; small: Decoded; full: { width: number; height: number }; before: string } | null>(null);

  useEffect(() => {
    if (!first || !firstKey) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setPreviewBusy(true);
      try {
        if (srcRef.current?.key !== firstKey) {
          srcRef.current?.small.close();
          srcRef.current = null;
          let d: Decoded;
          if (first.fmt === "pdf") {
            const pdf = await openPdfSource(first.file);
            try {
              d = await pdf.render(parsePageRange(first.pageSpec, pdf.pages)[0] ?? 1, s.pdfDpi, 2400);
            } finally {
              pdf.close();
            }
          } else d = await decodeAny(first.file, first.fmt);
          const small = shrink(d, 900);
          const full = { width: d.width, height: d.height };
          if (small.source !== d.source) d.close();
          srcRef.current = { key: firstKey, small, full, before: track(await decodedToBlob(small)) };
        }
        const src = srcRef.current!;
        if (cancelled) return;
        const e = withRotation(s.edit, first.rotate);
        const info = OUT_FORMATS[s.format];
        const up = orient(src.small, e);
        const oriented = up.temp ? track(await toBlob(up.temp)) : src.before;
        if (up.temp) up.temp.width = up.temp.height = 0;
        const out = outputSize(src.full.width, src.full.height, e);
        const c = renderEdited(src.small, e, { opaque: !info.alpha, full: src.full, scale: Math.min(1, 900 / Math.max(out.w, out.h)) });
        let afterBlob: Blob;
        let estimate: number | null = null;
        if (s.format === "jpeg" || s.format === "webp" || s.format === "avif" || s.format === "gif" || s.format === "svg") {
          afterBlob = (await encodeCanvas(c, { format: s.format, quality: e.quality, stripMetadata: true, icoSizes: s.icoSizes, trace: s.trace })).blob;
          if (s.format !== "svg" && s.format !== "gif") estimate = Math.round(afterBlob.size * ((out.w * out.h) / (c.width * c.height)));
        } else afterBlob = await toBlob(c);
        c.width = c.height = 0;
        if (cancelled) return;
        const o = orientedSize(src.full.width, src.full.height, e.rotate);
        setPreview({
          before: src.before,
          oriented,
          after: track(afterBlob),
          srcW: src.full.width,
          srcH: src.full.height,
          orientW: o.w,
          orientH: o.h,
          outW: out.w,
          outH: out.h,
          beforeBytes: first.file.size,
          estimate,
        });
      } catch {
        if (!cancelled) setPreview(null);
      } finally {
        if (!cancelled) setPreviewBusy(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-render when the first file or any setting changes
  }, [firstKey, first?.rotate, s, track]);

  /* --------------------------------- converting -------------------------------- */

  const run = async () => {
    const queue = items.filter((i) => i.status !== "done");
    if (!queue.length) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    setRunning(true);
    setOverall(0);
    setBundle(null);
    const order = new Map(items.map((i, n) => [i.id, n + 1]));
    const settings = s;
    const info = OUT_FORMATS[settings.format];
    let finished = 0;
    let failed = 0;

    await runPool(
      queue,
      poolSize(typeof navigator !== "undefined" ? navigator.hardwareConcurrency : 2),
      async (it) => {
        patch(it.id, { status: "working", progress: 0, outputs: [], error: undefined, note: undefined });
        const e = withRotation(settings.edit, it.rotate);
        const outputs: Output[] = [];
        const parts: PdfPart[] = [];
        const notes = new Set<string>();
        const fmt = it.fmt ?? (await probeFormat(it.file));
        const base = it.file.name.replace(/\.[^./\\]+$/, "");
        const n = order.get(it.id) ?? 1;
        try {
          const pdf = fmt === "pdf" ? await openPdfSource(it.file) : null;
          try {
            const pages = pdf ? parsePageRange(it.pageSpec, pdf.pages) : [0];
            if (!pages.length) throw new Error("No pages match. Check the page numbers.");
            for (let i = 0; i < pages.length; i++) {
              if (ctl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
              const src = pdf ? await pdf.render(pages[i], settings.pdfDpi) : await decodeAny(it.file, fmt);
              try {
                const c = renderEdited(src, e, { opaque: !info.alpha });
                try {
                  if (settings.format === "pdf") parts.push(await pdfPart(c, e.quality));
                  else {
                    const r = await encodeCanvas(c, { format: settings.format, quality: e.quality, stripMetadata: e.stripMetadata, icoSizes: settings.icoSizes, trace: settings.trace, source: { file: it.file, fmt } });
                    if (r.note) notes.add(r.note);
                    const name = renameOutput(e.rename, { name: pdf ? `${base}-p${pages[i]}` : it.file.name, n, w: c.width, h: c.height, ext: info.ext });
                    outputs.push({ blob: r.blob, url: track(r.blob), name, w: c.width, h: c.height });
                  }
                } finally {
                  c.width = c.height = 0;
                }
              } finally {
                src.close();
              }
              patch(it.id, { progress: (i + 1) / pages.length });
            }
          } finally {
            pdf?.close();
          }
          if (settings.format === "pdf") {
            if (settings.pdfMode === "separate") {
              const blob = await buildPdf(parts, settings.pdfSize, settings.pdfMargin, base);
              const name = renameOutput(e.rename, { name: it.file.name, n, ext: "pdf" });
              outputs.push({ blob, url: track(blob), name, w: parts[0]?.width ?? 0, h: parts[0]?.height ?? 0 });
            } else {
              pdfParts.current.set(it.id, parts);
              notes.add(`${parts.length} page${parts.length === 1 ? "" : "s"} added to your PDF`);
            }
          }
          patch(it.id, { status: "done", progress: 1, outputs, note: [...notes].join(" · ") || undefined });
        } catch (err) {
          if ((err as Error).name === "AbortError") patch(it.id, { status: "canceled", progress: 0 });
          else {
            failed++;
            patch(it.id, {
              status: "error",
              error: fmt === "heic" ? "This HEIC photo couldn't be opened here. Try Safari, or the Snapdeft app" : friendlyError(err, "Couldn't convert this file."),
            });
          }
        } finally {
          finished++;
          setOverall(finished / queue.length);
        }
      },
      { signal: ctl.signal },
    );

    if (ctl.signal.aborted) setItems((cur) => cur.map((i) => (i.status === "working" || (i.status === "queued" && queue.some((q) => q.id === i.id)) ? { ...i, status: "canceled", progress: 0 } : i)));

    if (settings.format === "pdf" && settings.pdfMode === "combine" && !ctl.signal.aborted) {
      const all = items.flatMap((i) => pdfParts.current.get(i.id) ?? []);
      if (all.length) {
        try {
          const blob = await buildPdf(all, settings.pdfSize, settings.pdfMargin, "Snapdeft images");
          const pattern = settings.edit.rename.includes("{name}") ? "Snapdeft images" : settings.edit.rename;
          setBundle({ blob, url: track(blob), name: renameOutput(pattern, { name: "Snapdeft images", n: 1, ext: "pdf" }), w: 0, h: 0 });
        } catch (e) {
          toast.error(friendlyError(e, "Couldn't build the PDF."));
        }
      }
    }

    setRunning(false);
    abortRef.current = null;
    if (!ctl.signal.aborted) {
      haptic(failed ? "error" : "success");
      if (failed) toast.error(`${failed} file${failed === 1 ? "" : "s"} couldn't be converted`, { description: "The rest are ready below." });
      else toast.success("All converted", { description: "Download, share, or grab everything as a .zip." });
    }
  };

  /* --------------------------------- delivering -------------------------------- */

  const allOutputs = useMemo(() => items.flatMap((i) => i.outputs), [items]);
  const pending = items.filter((i) => i.status !== "done").length;
  const hasPdfInput = items.some((i) => i.fmt === "pdf");

  const downloadAll = async () => {
    const list = bundle ? [bundle, ...allOutputs] : allOutputs;
    const names = uniqueNames(list.map((o) => o.name));
    try {
      const zip = await zipBlobs(list.map((o, k) => ({ name: names[k], blob: o.blob })));
      await deliverResult(zip, "Snapdeft images.zip", "converter", { files: list.length });
    } catch (e) {
      toast.error(friendlyError(e, "Couldn't make the zip."));
    }
  };

  const shareList = (bundle ? [bundle] : allOutputs).map((o) => toFile(o.blob, o.name));
  const canShare = shareList.length > 0 && canShareFiles(shareList);
  const doneItems = items.filter((i) => i.status === "done" && i.outputs.length);
  const totalBefore = doneItems.reduce((k, i) => k + i.file.size, 0);
  const totalAfter = doneItems.reduce((k, i) => k + i.outputs.reduce((m, o) => m + o.blob.size, 0), 0);

  return (
    <div className="space-y-5">
      <Dropzone
        accept={ACCEPT}
        multiple
        onFiles={(f) => void add(f)}
        testId="converter-dropzone"
        icon={<ImagePlus className="h-6 w-6" />}
        title={items.length ? "Add more files" : "Drop photos, scans or PDFs"}
        subtitle={`HEIC, JPG, PNG, WebP, AVIF, GIF, BMP, TIFF, SVG, ICO and PDF · up to ${MAX_BATCH} files at once. Drag & drop, tap or paste. Free, and it runs on your device`}
        className={items.length ? "min-h-0 p-6" : undefined}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div className="space-y-5">
          <section className="card space-y-4 p-5" aria-labelledby="cv-to">
            <h2 id="cv-to" className="text-base font-semibold text-ink">
              Convert to
            </h2>
            <FormatPicker s={s} set={set} hasPdfInput={hasPdfInput} />
          </section>
          <section className="card space-y-4 p-5" aria-labelledby="cv-edit">
            <div className="flex items-center justify-between gap-2">
              <h2 id="cv-edit" className="text-base font-semibold text-ink">
                Edit · applies to every file
              </h2>
              <button type="button" onClick={() => set({ edit: { ...DEFAULT_EDIT, quality: s.edit.quality, rename: s.edit.rename, stripMetadata: s.edit.stripMetadata } })} className="text-xs font-semibold text-ink-2 hover:text-ink">
                Reset edits
              </button>
            </div>
            <EditTabs s={s} set={set} onCropTab={setCropping} />
          </section>
        </div>
        <div className="lg:sticky lg:top-24 lg:self-start">
          <section className="card space-y-3 p-5" aria-labelledby="cv-preview">
            <h2 id="cv-preview" className="truncate text-base font-semibold text-ink">
              Live preview {first && <span className="text-sm font-medium text-ink-3">· {first.file.name}</span>}
            </h2>
            <LivePreview data={items.length ? preview : null} busy={previewBusy} crop={s.edit.crop} cropping={cropping} onCrop={(crop) => set({ edit: { ...s.edit, crop } })} />
          </section>
        </div>
      </div>

      {items.length > 0 && (
        <section className="space-y-4" aria-label="Files">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BatchCounter count={items.length} max={MAX_BATCH} />
            {totalBefore > 0 && totalAfter < totalBefore && (
              <p className="font-mono text-sm tabular-nums text-ink-2">
                {formatBytes(totalBefore)} → <span className="font-semibold text-ink">{formatBytes(totalAfter)}</span>
              </p>
            )}
          </div>

          {running ? (
            <Busy label={`Converting… ${Math.round(overall * 100)}%`} value={overall} onCancel={() => abortRef.current?.abort()} />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="lg" onClick={run} disabled={!pending} data-testid="converter-run">
                <ArrowRightLeft className="h-5 w-5" /> Convert {pending || ""} {pending === 1 ? "file" : "files"} to {OUT_FORMATS[s.format].label}
              </Button>
              {(allOutputs.length > 1 || (bundle && allOutputs.length > 0)) && (
                <Button size="lg" variant="secondary" onClick={downloadAll} data-testid="converter-zip">
                  <Archive className="h-5 w-5" /> Download all (.zip)
                </Button>
              )}
              {canShare && (
                <Button size="lg" variant="secondary" onClick={() => void shareFiles(shareList)} data-testid="converter-share-all">
                  <Share2 className="h-5 w-5" /> Share
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  setItems([]);
                  setBundle(null);
                  setPreview(null);
                  pdfParts.current.clear();
                }}
              >
                Clear all
              </Button>
            </div>
          )}

          {bundle && (
            <div className="card flex flex-wrap items-center gap-3 p-4" data-testid="converter-bundle">
              <span className="grid h-12 w-12 place-items-center rounded-[18px] bg-accent/10 text-accent">
                <FileText className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{bundle.name}</p>
                <p className="text-xs text-ink-2">All images in one PDF · {formatBytes(bundle.blob.size)}</p>
              </div>
              <Button size="sm" onClick={() => deliverResult(bundle.blob, bundle.name, "converter")} data-testid="converter-download">
                <Download className="h-4 w-4" /> Download PDF
              </Button>
            </div>
          )}

          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {items.map((it) => (
                <QueueRow
                  key={it.id}
                  testId="converter-item"
                  thumb={it.thumb}
                  icon={<ImagePlus className="h-6 w-6" />}
                  name={it.outputs.length === 1 ? it.outputs[0].name : it.file.name}
                  status={it.status}
                  progress={it.status === "working" ? it.progress : undefined}
                  before={it.file.size}
                  after={it.outputs.length ? it.outputs.reduce((k, o) => k + o.blob.size, 0) : undefined}
                  meta={
                    <>
                      {it.fmt ? IN_LABELS[it.fmt] : "…"} → {OUT_FORMATS[s.format].label}
                      {it.outputs.length === 1 && it.outputs[0].w ? ` · ${it.outputs[0].w}×${it.outputs[0].h}` : it.width ? ` · ${it.width}×${it.height}` : ""}
                      {it.pages ? ` · ${it.pages} page${it.pages === 1 ? "" : "s"}` : ""}
                    </>
                  }
                  note={it.error ?? it.note}
                  noteTone={it.error ? "error" : "info"}
                  onRemove={running ? undefined : () => remove(it.id)}
                  overlay={it.rotate ? <span className="absolute start-1 top-1 rounded-full bg-surface px-1.5 text-[10px] font-semibold text-ink">{it.rotate}°</span> : undefined}
                  actions={
                    <>
                      {it.outputs.map((o, k) => (
                        <Button key={o.url} size="sm" variant={k === 0 ? "primary" : "secondary"} onClick={() => deliverResult(o.blob, o.name, "converter")} data-testid="converter-download" aria-label={`Download ${o.name}`}>
                          <Download className="h-4 w-4" /> {it.outputs.length > 1 ? `p${k + 1}` : "Save"}
                        </Button>
                      ))}
                      {it.outputs.length > 0 && canShareFiles([toFile(it.outputs[0].blob, it.outputs[0].name)]) && (
                        <Button size="sm" variant="secondary" onClick={() => void shareFiles(it.outputs.map((o) => toFile(o.blob, o.name)))} aria-label={`Share ${it.file.name}`}>
                          <Share2 className="h-4 w-4" />
                        </Button>
                      )}
                      {!running && it.fmt !== "pdf" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Rotate ${it.file.name}`}
                          title="Rotate just this file"
                          onClick={() => {
                            setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, rotate: ((x.rotate + 90) % 360) as Rotation, status: "queued", outputs: [], note: undefined, error: undefined } : x)));
                            setBundle(null);
                          }}
                        >
                          <RotateCw className="h-4 w-4" />
                        </Button>
                      )}
                      {!running && it.fmt === "pdf" && !!it.pages && it.pages > 1 && (
                        <label className="flex items-center gap-1.5 text-xs text-ink-2">
                          Pages
                          <Input
                            value={it.pageSpec}
                            onChange={(ev) => setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, pageSpec: ev.target.value, status: "queued", outputs: [] } : x)))}
                            className="h-8 w-28 text-xs"
                            placeholder="all or 1-3,5"
                            aria-label={`Pages of ${it.file.name}`}
                          />
                        </label>
                      )}
                    </>
                  }
                />
              ))}
            </AnimatePresence>
          </ul>

          <p className="flex items-start gap-2 text-xs text-ink-3">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
            Your files never leave this device. To keep copies, download them or use Share to save into iCloud Drive, Google Drive or any drive app.
          </p>
        </section>
      )}
    </div>
  );
}
