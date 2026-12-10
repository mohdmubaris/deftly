"use client";
import { Archive, CircleCheck, Download, FileText, FileVideoCamera, Image as ImageIcon, Shrink, Trash, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Busy, SizeCompare } from "@/components/tools/scanner/common";
import { compressPdf, friendlyError } from "@/components/tools/scanner/pdf";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Input, Select } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { SIZE_PRESETS, targetBytesFor, type SizePreset } from "@/lib/utils/compression";
import { formatBytes } from "@/lib/utils/format";
import { compressedName, IMAGE_FORMATS, kindOf, queueProgress, uniqueNames, type ImageFormat, type MediaKind } from "./logic";
import { compressImage, compressVideo, SkipError, zipBlobs } from "./media";

type Status = "queued" | "working" | "done" | "skipped" | "error" | "canceled";
interface Item {
  id: string;
  file: File;
  kind: MediaKind;
  status: Status;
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
  const cancelRef = useRef<{ cancelled: boolean; current: (() => void) | null } | null>(null);

  useEffect(() => () => cancelRef.current?.current?.(), []);

  const patch = (id: string, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const add = (files: File[]) => {
    const next: Item[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      const kind = kindOf(file);
      if (kind) next.push({ id: `c${++seq}`, file, kind, status: "queued", progress: 0 });
      else rejected.push(file.name);
    }
    if (rejected.length) toast.error("Some files were skipped", { description: `Only videos, images and PDFs: ${rejected.slice(0, 3).join(", ")}` });
    if (next.length) {
      setItems((cur) => [...cur, ...next]);
      haptic("tick");
    }
  };

  const run = async () => {
    const queue = items.filter((i) => i.status !== "done");
    if (!queue.length) return;
    const custom = Number(customMb);
    if (preset === "custom" && !(custom >= 0.1 && custom <= 4096)) return void toast.error("Enter a target size in MB (for example 10).");
    const ctl = { cancelled: false, current: null as (() => void) | null };
    cancelRef.current = ctl;
    setRunning(true);
    setOverall(0);
    let done = 0;
    for (const it of queue) {
      if (ctl.cancelled) break;
      const target = targetBytesFor(preset, it.file.size, custom);
      patch(it.id, { status: "working", progress: 0, note: undefined, result: undefined });
      const onProgress = (p: number) => {
        patch(it.id, { progress: p });
        setOverall(queueProgress(done, p, queue.length));
      };
      try {
        if (it.file.size <= target && preset !== "small") {
          patch(it.id, { status: "done", progress: 1, result: it.file, outName: it.file.name, note: "Already small enough — kept as is 🎉" });
        } else {
          let blob: Blob;
          let ext: string;
          let note: string | undefined;
          if (it.kind === "image") {
            const ctrl = new AbortController();
            ctl.current = () => ctrl.abort();
            const r = await compressImage(it.file, target, format, maxEdge ? Number(maxEdge) : null, ctrl.signal);
            blob = r.blob;
            ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
            if (format === "webp" && blob.type !== "image/webp") note = "This browser can't save WebP, so it used another format.";
            if (!r.fits) note = `Smallest we could make it: ${formatBytes(blob.size)}.`;
          } else if (it.kind === "pdf") {
            const ctrl = new AbortController();
            ctl.current = () => ctrl.abort();
            blob = await compressPdf(it.file, { targetBytes: target, onProgress, signal: ctrl.signal });
            ext = "pdf";
            if (blob.size > target) note = `Smallest we could make it: ${formatBytes(blob.size)}.`;
          } else {
            const job = compressVideo(it.file, target, onProgress);
            ctl.current = job.cancel;
            const r = await job.promise;
            blob = r.blob;
            ext = "mp4";
            note = r.note;
          }
          if (blob.size >= it.file.size) {
            patch(it.id, { status: "done", progress: 1, result: it.file, outName: it.file.name, note: "Already well compressed — kept your original." });
          } else {
            patch(it.id, { status: "done", progress: 1, result: blob, outName: compressedName(it.file.name, ext), note });
          }
        }
      } catch (e) {
        const err = e as Error;
        if (ctl.cancelled || err.name === "AbortError" || err.name === "ConversionCanceledError") patch(it.id, { status: "canceled", progress: 0 });
        else if (e instanceof SkipError) patch(it.id, { status: "skipped", note: err.message });
        else patch(it.id, { status: "error", note: friendlyError(e, "Couldn't compress this file.") });
      } finally {
        ctl.current = null;
      }
      done++;
      setOverall(queueProgress(done, 0, queue.length));
    }
    if (ctl.cancelled) setItems((cur) => cur.map((i) => (i.status === "working" || (i.status === "queued" && queue.some((q) => q.id === i.id)) ? { ...i, status: "canceled", progress: 0 } : i)));
    setRunning(false);
    cancelRef.current = null;
    if (!ctl.cancelled) {
      haptic("success");
      toast.success("All done 🎉", { description: "Download each file, or everything as a .zip." });
    }
  };

  const cancel = () => {
    const c = cancelRef.current;
    if (!c) return;
    c.cancelled = true;
    c.current?.();
  };

  const finished = items.filter((i) => i.status === "done" && i.result);
  const downloadAll = async () => {
    const names = uniqueNames(finished.map((i) => i.outName ?? i.file.name));
    try {
      const zip = await zipBlobs(finished.map((i, n) => ({ name: names[n], blob: i.result! })));
      await deliverResult(zip, "Deftly compressed.zip", "compressor", { files: finished.length });
    } catch (e) {
      toast.error(friendlyError(e, "Couldn't make the zip."));
    }
  };

  const before = finished.reduce((n, i) => n + i.file.size, 0);
  const after = finished.reduce((n, i) => n + (i.result?.size ?? 0), 0);
  const hasImages = items.some((i) => i.kind === "image");

  return (
    <div className="space-y-5">
      <Dropzone
        accept="video/*,image/*,application/pdf,.pdf,.mov,.mkv,.heic,.heif"
        multiple
        onFiles={add}
        testId="compressor-dropzone"
        icon={<Shrink className="h-6 w-6" />}
        title={items.length ? "Add more files" : "Drop videos, photos or PDFs"}
        subtitle="Add as many as you like — they're compressed one after another. Free · runs on your device, nothing is uploaded."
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
              <Input
                type="number"
                inputMode="decimal"
                min={0.1}
                step={0.5}
                value={customMb}
                onChange={(e) => setCustomMb(e.target.value)}
                aria-label="Target size in MB"
                className="w-32"
                data-testid="compressor-custom-mb"
              />
              <span className="text-sm text-ink-2">MB per file</span>
            </div>
          )}
          <p className="text-xs text-ink-3">
            {preset === "small" ? "Each file ends up around 40% of its size." : `Each file is made to fit under ${formatBytes(targetBytesFor(preset, 0, Number(customMb) || 10))}.`}
          </p>
        </div>
        {hasImages && (
          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm font-medium text-ink">Photos as</p>
              <Segmented ariaLabel="Photo format" value={format} onChange={setFormat} options={(Object.keys(IMAGE_FORMATS) as ImageFormat[]).map((f) => ({ value: f, label: IMAGE_FORMATS[f].label }))} />
            </div>
            <div className="space-y-2">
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
            <p className="text-xs text-ink-3 sm:col-span-2">Location and camera details are removed from photos automatically.</p>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <>
          {running ? (
            <Busy label={`Compressing… ${Math.round(overall * 100)}%`} value={overall} />
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={run} disabled={!items.some((i) => i.status !== "done")} data-testid="compressor-run">
                <Shrink className="h-5 w-5" /> Compress {items.filter((i) => i.status !== "done").length || ""} file{items.filter((i) => i.status !== "done").length === 1 ? "" : "s"}
              </Button>
              {finished.length > 1 && (
                <Button size="lg" variant="secondary" onClick={downloadAll} data-testid="compressor-zip">
                  <Archive className="h-5 w-5" /> Download all (.zip)
                </Button>
              )}
              <Button variant="ghost" onClick={() => setItems([])}>
                Clear
              </Button>
            </div>
          )}
          {running && (
            <Button variant="secondary" onClick={cancel} data-testid="compressor-cancel">
              <X className="h-4 w-4" /> Cancel
            </Button>
          )}
          {finished.length > 0 && after < before && (
            <p className="text-sm text-ink-2">
              🎉 Saved {formatBytes(before - after)} across {finished.length} file{finished.length === 1 ? "" : "s"}.
            </p>
          )}

          <ul className="space-y-2" aria-label="Files">
            {items.map((it) => {
              const Icon = ICONS[it.kind];
              return (
                <li key={it.id} data-testid="compressor-item" data-status={it.status} className="rounded-2xl border border-line bg-surface p-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                      {it.status === "done" ? <CircleCheck className="h-5 w-5 text-success" /> : <Icon className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink" title={it.file.name}>
                        {it.file.name}
                      </p>
                      {it.status === "done" && it.result ? (
                        <SizeCompare before={it.file.size} after={it.result.size} className="text-sm" />
                      ) : (
                        <p className={cn("text-sm", it.status === "error" || it.status === "skipped" ? "text-danger" : "text-ink-2")}>
                          {formatBytes(it.file.size)} ·{" "}
                          {it.status === "queued"
                            ? "Waiting"
                            : it.status === "working"
                              ? `Working… ${Math.round(it.progress * 100)}%`
                              : it.status === "canceled"
                                ? "Cancelled"
                                : it.status === "skipped"
                                  ? "Skipped"
                                  : "Failed"}
                        </p>
                      )}
                    </div>
                    {it.status === "done" && it.result ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => deliverResult(it.result!, it.outName ?? it.file.name, "compressor", { before: it.file.size, after: it.result!.size })}
                        aria-label={`Download ${it.outName}`}
                        data-testid="compressor-download"
                      >
                        <Download className="h-4 w-4" /> <span className="hidden sm:inline">Download</span>
                      </Button>
                    ) : (
                      !running && (
                        <button
                          type="button"
                          aria-label={`Remove ${it.file.name}`}
                          onClick={() => setItems((cur) => cur.filter((x) => x.id !== it.id))}
                          className="grid h-10 w-10 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-danger"
                        >
                          <Trash className="h-4 w-4" />
                        </button>
                      )
                    )}
                  </div>
                  {it.status === "working" && <Progress value={it.kind === "image" ? null : it.progress} className="mt-3" label={`Compressing ${it.file.name}`} />}
                  {it.note && <p className={cn("mt-2 text-sm", it.status === "skipped" || it.status === "error" ? "text-danger" : "text-ink-2")}>{it.note}</p>}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {!items.length && <p className="text-center text-sm text-ink-3">📦 Tip: “Fit under 16 MB” makes videos small enough for WhatsApp.</p>}
    </div>
  );
}
