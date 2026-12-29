"use client";
import { Camera, ChevronLeft, ChevronRight, FileDown, ImagePlus, Images, RotateCcw, RotateCw, Trash } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { formatBytes, safeFileName } from "@/lib/utils/format";
import { Busy, nextId, OptionRow, useDragReorder } from "./common";
import { layoutImagePage, MARGINS, moveItem, rotateBy, type MarginId, type PageSizeId, type Rotation } from "./logic";
import { friendlyError, imageForPdf, loadPdfLib, toPdfBlob } from "./pdf";

interface Item {
  id: string;
  file: File;
  url: string;
  rotation: Rotation;
  broken?: boolean;
}

const IMAGE_ACCEPT = "image/*,.heic,.heif,.avif,.webp";
const isImage = (f: File) => f.type.startsWith("image/") || /\.(heic|heif|avif|webp|jpe?g|png|gif|bmp)$/i.test(f.name);

export function MakePdf() {
  const [items, setItems] = useState<Item[]>([]);
  const [size, setSize] = useState<PageSizeId>("a4");
  const [margin, setMargin] = useState<MarginId>("small");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; pages: number } | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const set = urls.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const add = (files: File[]) => {
    const imgs = files.filter(isImage);
    if (imgs.length < files.length) toast.error("Only photos and images can be added here.", { description: "To combine PDFs, use the Merge tab." });
    if (!imgs.length) return;
    const next = imgs.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return { id: nextId("img"), file, url, rotation: 0 as Rotation };
    });
    setItems((cur) => [...cur, ...next]);
    setResult(null);
    haptic("tick");
  };

  const remove = (id: string) =>
    setItems((cur) => {
      const it = cur.find((i) => i.id === id);
      if (it) {
        URL.revokeObjectURL(it.url);
        urls.current.delete(it.url);
      }
      return cur.filter((i) => i.id !== id);
    });

  const move = (from: number, to: number) => {
    setItems((cur) => moveItem(cur, from, to));
    setResult(null);
  };
  const { itemProps, dragging, over } = useDragReorder(move);

  const rotate = (id: string, delta: 90 | -90) => {
    setItems((cur) => cur.map((i) => (i.id === id ? { ...i, rotation: rotateBy(i.rotation, delta) } : i)));
    setResult(null);
  };

  const create = async () => {
    const usable = items.filter((i) => !i.broken);
    if (!usable.length) return toast.error("Add at least one photo your browser can open.");
    setBusy(0);
    try {
      const { PDFDocument } = await loadPdfLib();
      const pdf = await PDFDocument.create();
      pdf.setTitle(name.trim() || "Scan");
      pdf.setProducer("Snapdeft");
      pdf.setCreator("Snapdeft");
      const skipped: string[] = [];
      for (let i = 0; i < usable.length; i++) {
        const it = usable[i];
        try {
          const img = await imageForPdf(it.file, it.rotation);
          const embedded = img.kind === "png" ? await pdf.embedPng(img.bytes) : await pdf.embedJpg(img.bytes);
          const l = layoutImagePage(img.width, img.height, size, MARGINS[margin]);
          const page = pdf.addPage([l.pageW, l.pageH]);
          page.drawImage(embedded, { x: l.x, y: l.y, width: l.w, height: l.h });
        } catch {
          skipped.push(it.file.name);
        }
        setBusy((i + 1) / usable.length);
      }
      if (!pdf.getPageCount()) throw new Error("None of these images could be opened in this browser.");
      const blob = toPdfBlob(await pdf.save({ useObjectStreams: true }));
      const stamp = new Date().toISOString().slice(0, 10);
      const fileName = `${safeFileName(name.trim() || `Scan ${stamp}`)}.pdf`;
      setResult({ blob, name: fileName, pages: pdf.getPageCount() });
      if (skipped.length) toast.warning(`Skipped ${skipped.length} image${skipped.length > 1 ? "s" : ""} this browser can't open`, { description: skipped.join(", ") });
      await deliverResult(blob, fileName, "scanner", { kind: "images-to-pdf", pages: pdf.getPageCount() });
    } catch (e) {
      haptic("error");
      toast.error(friendlyError(e, "Couldn't make the PDF."));
    } finally {
      setBusy(null);
    }
  };

  if (!items.length) {
    return (
      <div className="grid gap-3 sm:grid-cols-1">
        <div className="sm:hidden">
          <Dropzone
            accept="image/*"
            capture="environment"
            multiple
            onFiles={add}
            testId="makepdf-camera"
            icon={<Camera className="h-6 w-6" />}
            title="Take a photo"
            subtitle="Snap each page with your camera"
          />
        </div>
        <Dropzone
          accept={IMAGE_ACCEPT}
          multiple
          onFiles={add}
          testId="makepdf-dropzone"
          icon={<Images className="h-6 w-6" />}
          title="Add photos or images"
          subtitle="JPG, PNG, WebP, HEIC… Drop, paste or tap. They become one PDF, in the order you choose. Free · runs on your device."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Pages">
        {items.map((it, i) => (
          <li
            key={it.id}
            data-testid="makepdf-item"
            {...itemProps(i)}
            className={cn(
              "group relative flex cursor-grab flex-col overflow-hidden rounded-[18px] border bg-surface transition active:cursor-grabbing",
              dragging === i ? "opacity-40" : "",
              over === i && dragging !== i ? "border-accent ring-4 ring-accent/15" : "border-line",
            )}
          >
            <div className="relative grid aspect-[3/4] place-items-center overflow-hidden bg-surface-2 p-2">
              {it.broken ? (
                <p className="px-2 text-center text-xs text-ink-2">This browser can&apos;t open this image (HEIC opens in Safari or the Snapdeft app).</p>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                <img
                  src={it.url}
                  alt={`Page ${i + 1}: ${it.file.name}`}
                  draggable={false}
                  onError={() => setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, broken: true } : x)))}
                  className="max-h-full max-w-full rounded-md object-contain shadow-sm transition-transform duration-300"
                  style={{ transform: `rotate(${it.rotation}deg)` }}
                />
              )}
              <span className="absolute start-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">{i + 1}</span>
            </div>
            <div className="flex items-center justify-between gap-1 p-1.5">
              <div className="flex">
                <IconBtn label={`Move page ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" />
                </IconBtn>
                <IconBtn label={`Move page ${i + 1} later`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                  <ChevronRight className="h-4 w-4 rtl:-scale-x-100" />
                </IconBtn>
              </div>
              <div className="flex">
                <IconBtn label={`Rotate page ${i + 1} left`} onClick={() => rotate(it.id, -90)}>
                  <RotateCcw className="h-4 w-4" />
                </IconBtn>
                <IconBtn label={`Rotate page ${i + 1} right`} onClick={() => rotate(it.id, 90)}>
                  <RotateCw className="h-4 w-4" />
                </IconBtn>
                <IconBtn label={`Remove page ${i + 1}`} onClick={() => remove(it.id)} danger>
                  <Trash className="h-4 w-4" />
                </IconBtn>
              </div>
            </div>
          </li>
        ))}
        <li className="flex flex-col gap-2">
          <AddMore onFiles={add} />
        </li>
      </ul>

      <div className="card space-y-4 p-5">
        <OptionRow label="Page size">
          <div data-testid="makepdf-pagesize">
            <Segmented
              ariaLabel="Page size"
              value={size}
              onChange={setSize}
              options={[
                { value: "a4", label: "A4" },
                { value: "letter", label: "Letter" },
                { value: "fit", label: "Fit to photo" },
              ]}
            />
          </div>
        </OptionRow>
        <OptionRow label="Margins">
          <div data-testid="makepdf-margin">
            <Segmented
              ariaLabel="Margins"
              value={margin}
              onChange={setMargin}
              options={[
                { value: "none", label: "None" },
                { value: "small", label: "Small" },
                { value: "normal", label: "Normal" },
              ]}
            />
          </div>
        </OptionRow>
        <OptionRow label="File name" htmlFor="makepdf-name">
          <Input id="makepdf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Scan" className="sm:w-64" maxLength={100} />
        </OptionRow>
        <p className="text-xs text-ink-3">Tip: drag pages to reorder, or use the arrows. Photos are straightened using their camera orientation.</p>
      </div>

      {busy !== null ? (
        <Busy label="Building your PDF…" value={busy} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={create} data-testid="makepdf-create">
            <FileDown className="h-5 w-5" /> Make PDF · {items.length} page{items.length > 1 ? "s" : ""}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              items.forEach((i) => remove(i.id));
              setResult(null);
            }}
          >
            Start over
          </Button>
          {result && (
            <span className="text-sm text-ink-2" data-testid="makepdf-result">
              🎉 Ready: {result.name} · {result.pages} page{result.pages > 1 ? "s" : ""} · {formatBytes(result.blob.size)}{" "}
              <button
                type="button"
                className="font-semibold text-accent hover:underline"
                onClick={() => deliverResult(result.blob, result.name, "scanner", { kind: "images-to-pdf" })}
              >
                Download again
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function AddMore({ onFiles }: { onFiles: (f: File[]) => void }) {
  return (
    <>
      <Dropzone
        accept={IMAGE_ACCEPT}
        multiple
        onFiles={onFiles}
        testId="makepdf-add"
        className="aspect-[3/4] min-h-0 flex-1 gap-2 p-4"
        icon={<ImagePlus className="h-6 w-6" />}
        title="Add more"
      />
      <div className="sm:hidden">
        <Dropzone accept="image/*" capture="environment" multiple onFiles={onFiles} className="gap-2 p-4" icon={<Camera className="h-6 w-6" />} title="Camera" />
      </div>
    </>
  );
}

export function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid h-9 w-9 place-items-center rounded-full text-ink-2 transition hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-30",
        danger ? "hover:text-danger" : "hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
