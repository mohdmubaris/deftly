"use client";
import { Archive, Download, FileText, FileVideoCamera, Image as ImageIcon, Info, Share2, ShieldCheck, Shrink } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BatchCounter, QueueRow, type QueueStatus } from "@/components/tools/batch/queue";
import { canShareFiles, shareFiles, toFile } from "@/components/tools/batch/share";
import { usePasteFiles } from "@/components/tools/batch/use-paste";
import { makeThumb, probeFormat } from "@/components/tools/converter/decode";
import { Busy } from "@/components/tools/scanner/common";
import { compressPdf, friendlyError } from "@/components/tools/scanner/pdf";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { SIZE_PRESETS, targetBytesFor, type SizePreset } from "@/lib/utils/compression";
import { formatBytes } from "@/lib/utils/format";
import { MAX_BATCH, poolSize, runPool, takeUpTo } from "@/lib/utils/pool";
import { compressedName, IMAGE_FORMATS, kindOf, queueProgress, uniqueNames, type ImageFormat, type MediaKind } from "./logic";
import { compressImage, compressVideo, SkipError, zipBlobs } from "./media";

interface Item {
  id: string;
  file: File;
  kind: MediaKind;
  thumb?: string;
  status: QueueStatus;
  progress: number;
  result?: Blob;
  outName?: string;
  note?: string;
}

const ICONS: Record<MediaKind, typeof ImageIcon> = { image: ImageIcon, video: FileVideoCamera, pdf: FileText };
const MAX_EDGES = [
  { value: "", label: "Keep size" },
  { value: "3840", label: "4K · 3840 px" },
  { value: "2560", label: "2560 px" },
  { value: "1920", label: "Full HD · 1920 px" },
  { value: "1280", label: "1280 px" },
];
let seq = 0;

export function CompressorTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [preset, setPreset] = useState<SizePreset["id"]>("whatsapp");
  const [customMb, setCustomMb] = useState("10");
  const [format, setFormat] = useState<ImageFormat>("jpeg");
  const [maxEdge, setMaxEdge] = useState("");
  const [running, setRunning] = useState(false);
  const [overall, setOverall] = useState(0);
  const ctlRef = useRef<{ abort: AbortController; cancels: Set<() => void> } | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const bag = urls.current;
    return () => {
      ctlRef.current?.abort.abort();
      ctlRef.current?.cancels.forEach((c) => c());
      bag.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const patch = (id: string, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const add = async (files: File[]) => {
    if (running) return void toast.message("Hang on, finishing this batch first");
    const next: Item[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      const kind = kindOf(file);
      if (kind) next.push({ id: `c${++seq}`, file, kind, status: "queued", progress: 0 });
      else rejected.push(file.name);
    }
    if (rejected.length) toast.error("Some files were skipped", { description: `Only videos, images and PDFs: ${rejected.slice(0, 3).join(", ")}` });
    const { accepted, rejected: over } = takeUpTo(items.length, next, MAX_BATCH);
    if (over) toast.message(`Up to ${MAX_BATCH} files at once`, { description: `${over} file${over === 1 ? " wasn't" : "s weren't"} added. Compress these first, then add more.` });
    if (!accepted.length) return;
    setItems((cur) => [...cur, ...accepted]);
    haptic("tick");
    await runPool(
      accepted.filter((i) => i.kind !== "video"),
      2,
      async (it) => {
        const t = await makeThumb(it.file, await probeFormat(it.file), 160);
        urls.current.add(t.url);
        patch(it.id, { thumb: t.url });
      },
      { onError: () => {} },
    );
  };

  usePasteFiles((f) => void add(f), !running);

  const run = async () => {
    const queue = items.filter((i) => i.status !== "done");
    if (!queue.length) return;
    const custom = Number(customMb);
    if (preset === "custom" && !(custom >= 0.1 && custom <= 4096)) return void toast.error("Enter a target size in MB, for example 10");
    const ctl = { abort: new AbortController(), cancels: new Set<() => void>() };
    ctlRef.current = ctl;
    setRunning(true);
    setOverall(0);
    const progress = new Map<string, number>();
    let done = 0;
    const bump = () => {
      let cur = 0;
      progress.forEach((p) => (cur += p));
      setOverall(queueProgress(done, cur, queue.length));
    };

    const one = async (it: Item) => {
      if (ctl.abort.signal.aborted) return;
      const target = targetBytesFor(preset, it.file.size, custom);
      patch(it.id, { status: "working", progress: 0, note: undefined, result: undefined });
      const onProgress = (p: number) => {
        patch(it.id, { progress: p });
        progress.set(it.id, p);
        bump();
      };
      try {
        if (it.file.size <= target && preset !== "small") {
          patch(it.id, { status: "done", progress: 1, result: it.file, outName: it.file.name, note: "Already small enough, kept as is" });
        } else {
          let blob: Blob;
          let ext: string;
          let note: string | undefined;
          if (it.kind === "image") {
            const r = await compressImage(it.file, target, format, maxEdge ? Number(maxEdge) : null, ctl.abort.signal);
            blob = r.blob;
            ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
            if (format === "webp" && blob.type !== "image/webp") note = "This browser can't save WebP, so it used another format";
            if (!r.fits) note = `Smallest we could make it: ${formatBytes(blob.size)}`;
          } else if (it.kind === "pdf") {
            blob = await compressPdf(it.file, { targetBytes: target, onProgress, signal: ctl.abort.signal });
            ext = "pdf";
            if (blob.size > target) note = `Smallest we could make it: ${formatBytes(blob.size)}`;
          } else {
            const job = compressVideo(it.file, target, onProgress);
            ctl.cancels.add(job.cancel);
            try {
              const r = await job.promise;
              blob = r.blob;
              note = r.note;
            } finally {
              ctl.cancels.delete(job.cancel);
            }
            ext = "mp4";
          }
          if (blob.size >= it.file.size) patch(it.id, { status: "done", progress: 1, result: it.file, outName: it.file.name, note: "Already well compressed, kept your original" });
          else patch(it.id, { status: "done", progress: 1, result: blob, outName: compressedName(it.file.name, ext), note });
        }
      } catch (e) {
        const err = e as Error;
        if (ctl.abort.signal.aborted || err.name === "AbortError" || err.name === "ConversionCanceledError") patch(it.id, { status: "canceled", progress: 0 });
        else if (e instanceof SkipError) patch(it.id, { status: "skipped", note: err.message });
        else patch(it.id, { status: "error", note: friendlyError(e, "Couldn't compress this file") });
      } finally {
        progress.delete(it.id);
        done++;
        bump();
      }
    };

    // Photos in parallel (small pool); PDFs and videos one at a time, because they're heavy.
    await runPool(
      queue.filter((i) => i.kind === "image"),
      poolSize(typeof navigator !== "undefined" ? navigator.hardwareConcurrency : 2),
      one,
      { signal: ctl.abort.signal },
    );
    await runPool(
      queue.filter((i) => i.kind !== "image"),
      1,
      one,
      { signal: ctl.abort.signal },
    );

    const cancelled = ctl.abort.signal.aborted;
    if (cancelled) setItems((cur) => cur.map((i) => (i.status === "working" || (i.status === "queued" && queue.some((q) => q.id === i.id)) ? { ...i, status: "canceled", progress: 0 } : i)));
    setRunning(false);
    ctlRef.current = null;
    if (!cancelled) {
      haptic("success");
      toast.success("All done", { description: "Download each file, or everything as a .zip" });
    }
  };

  const cancel = () => {
    const c = ctlRef.current;
    if (!c) return;
    c.abort.abort();
    c.cancels.forEach((fn) => fn());
  };

  const finished = items.filter((i) => i.status === "done" && i.result);
  const files = () => {
    const names = uniqueNames(finished.map((i) => i.outName ?? i.file.name));
    return finished.map((i, n) => ({ name: names[n], blob: i.result! }));
  };
  const downloadAll = async () => {
    try {
      const zip = await zipBlobs(files());
      await deliverResult(zip, "Snapdeft compressed.zip", "compressor", { files: finished.length });
    } catch (e) {
      toast.error(friendlyError(e, "Couldn't make the zip"));
    }
  };
  const shareList = finished.map((i) => toFile(i.result!, i.outName ?? i.file.name));
  const canShare = shareList.length > 0 && canShareFiles(shareList);

  const before = finished.reduce((n, i) => n + i.file.size, 0);
  const after = finished.reduce((n, i) => n + (i.result?.size ?? 0), 0);
  const hasImages = items.some((i) => i.kind === "image");
  const videos = items.filter((i) => i.kind === "video").length;
  const pending = items.filter((i) => i.status !== "done").length;

  return (
    <div className="space-y-5">
      <Dropzone
        accept="video/*,image/*,application/pdf,.pdf,.mov,.mkv,.heic,.heif,.tif,.tiff,.avif"
        multiple
        onFiles={(f) => void add(f)}
        testId="compressor-dropzone"
        icon={<Shrink className="h-6 w-6" />}
        title={items.length ? "Add more files" : "Drop videos, photos or PDFs"}
        subtitle={`Up to ${MAX_BATCH} files at once. Drag and drop, tap or paste. Free, and nothing is uploaded`}
        className={items.length ? "min-h-0 p-6" : undefined}
      />

      <div className="card space-y-4 p-5">
        <div className="space-y-2">
          <p className="text-sm font-medium text-ink">Target</p>
          <div data-testid="compressor-preset">
            <Segmented ariaLabel="Target size" value={preset} onChange={setPreset} options={SIZE_PRESETS.map((p) => ({ value: p.id, label: p.label }))} />
          </div>
          {preset === "custom" && (
            <div className="flex items-center gap-2">
              <Input type="number" inputMode="decimal" min={0.1} step={0.5} value={customMb} onChange={(e) => setCustomMb(e.target.value)} aria-label="Target size in MB" className="w-32" data-testid="compressor-custom-mb" />
              <span className="text-sm text-ink-2">MB per file</span>
            </div>
          )}
          <p className="text-xs text-ink-3">
            {preset === "small" ? "Each file ends up around 40% of its size" : `Each file is made to fit under ${formatBytes(targetBytesFor(preset, 0, Number(customMb) || 10))}`}
          </p>
        </div>
        {hasImages && (
          <div className="grid grid-cols-2 gap-4 border-t border-line pt-4">
            <div className="col-span-2 space-y-2 sm:col-span-1">
              <p className="text-sm font-medium text-ink">Photos as</p>
              <Segmented ariaLabel="Photo format" value={format} onChange={setFormat} options={(Object.keys(IMAGE_FORMATS) as ImageFormat[]).map((f) => ({ value: f, label: IMAGE_FORMATS[f].label }))} />
            </div>
            <div className="col-span-2 space-y-2 sm:col-span-1">
              <label htmlFor="cmp-edge" className="block text-sm font-medium text-ink">
                Max photo size
              </label>
              <Select id="cmp-edge" value={maxEdge} onChange={(e) => setMaxEdge(e.target.value)}>
                {MAX_EDGES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </div>
            <p className="col-span-2 text-xs text-ink-3">Location and camera details are removed from photos automatically. Need other formats, crops or watermarks? Use the Image converter</p>
          </div>
        )}
        {videos > 0 && (
          <p className="flex items-start gap-2 border-t border-line pt-4 text-xs text-ink-2">
            <Info className="mt-px h-4 w-4 shrink-0 text-ink-3" />
            Photos are compressed a few at a time. Videos and PDFs go one after another, because each one uses most of your device&apos;s power
          </p>
        )}
      </div>

      {items.length > 0 && (
        <section className="space-y-4" aria-label="Files">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <BatchCounter count={items.length} max={MAX_BATCH} />
            {finished.length > 0 && after < before && (
              <p className="font-mono text-sm tabular-nums text-ink-2">
                {formatBytes(before)} → <span className="font-semibold text-ink">{formatBytes(after)}</span> across {finished.length} file{finished.length === 1 ? "" : "s"}
              </p>
            )}
          </div>

          {running ? (
            <Busy label={`Compressing… ${Math.round(overall * 100)}%`} value={overall} onCancel={cancel} />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="lg" onClick={run} disabled={!pending} data-testid="compressor-run">
                <Shrink className="h-5 w-5" /> Compress {pending || ""} file{pending === 1 ? "" : "s"}
              </Button>
              {finished.length > 1 && (
                <Button size="lg" variant="secondary" onClick={downloadAll} data-testid="compressor-zip">
                  <Archive className="h-5 w-5" /> Download all (.zip)
                </Button>
              )}
              {canShare && (
                <Button size="lg" variant="secondary" onClick={() => void shareFiles(shareList)} data-testid="compressor-share-all">
                  <Share2 className="h-5 w-5" /> Share
                </Button>
              )}
              <Button variant="ghost" onClick={() => setItems([])}>
                Clear all
              </Button>
            </div>
          )}

          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {items.map((it) => {
                const Icon = ICONS[it.kind];
                const tone = it.status === "error" ? "error" : it.status === "skipped" ? "warn" : "info";
                return (
                  <QueueRow
                    key={it.id}
                    testId="compressor-item"
                    thumb={it.thumb}
                    icon={<Icon className="h-6 w-6" />}
                    name={it.outName ?? it.file.name}
                    status={it.status}
                    progress={it.status === "working" ? (it.kind === "image" ? null : it.progress) : undefined}
                    before={it.file.size}
                    after={it.status === "done" && it.result ? it.result.size : undefined}
                    meta={it.kind === "image" ? "Photo" : it.kind === "pdf" ? "PDF" : "Video"}
                    note={it.note}
                    noteTone={tone}
                    onRemove={running ? undefined : () => setItems((cur) => cur.filter((x) => x.id !== it.id))}
                    actions={
                      it.status === "done" && it.result ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => deliverResult(it.result!, it.outName ?? it.file.name, "compressor", { before: it.file.size, after: it.result!.size })}
                            aria-label={`Download ${it.outName}`}
                            data-testid="compressor-download"
                          >
                            <Download className="h-4 w-4" /> Download
                          </Button>
                          {canShareFiles([toFile(it.result, it.outName ?? it.file.name)]) && (
                            <Button size="sm" variant="secondary" onClick={() => void shareFiles([toFile(it.result!, it.outName ?? it.file.name)])} aria-label={`Share ${it.outName}`}>
                              <Share2 className="h-4 w-4" />
                            </Button>
                          )}
                        </>
                      ) : undefined
                    }
                  />
                );
              })}
            </AnimatePresence>
          </ul>
          <p className="flex items-start gap-2 text-xs text-ink-3">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
            Your files never leave this device. To keep copies, download them or use Share to save into iCloud Drive, Google Drive or any drive app
          </p>
        </section>
      )}
      {!items.length && <p className="text-center text-sm text-ink-3">Tip: “Fit under 16 MB” makes videos small enough for WhatsApp</p>}
    </div>
  );
}
