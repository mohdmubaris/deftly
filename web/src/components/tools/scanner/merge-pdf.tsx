"use client";
import { ArrowDown, ArrowUp, Combine, FilePlus, FileText, GripVertical, Trash } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Input } from "@/components/ui/field";
import { canvasToBlob, deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { formatBytes, safeFileName } from "@/lib/utils/format";
import { Busy, nextId, useDragReorder } from "./common";
import { moveItem } from "./logic";
import { IconBtn } from "./make-pdf";
import { friendlyError, isPdf, loadPdfLib, openPdfjs, renderPage, scaleForEdge, toPdfBlob, closePdf } from "./pdf";

interface Item {
  id: string;
  file: File;
  pages: number | null;
  thumb: string | null;
  error?: string;
}

export function MergePdf() {
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const thumbs = useRef(new Set<string>());

  useEffect(() => {
    const set = thumbs.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const inspect = async (it: Item) => {
    try {
      const doc = await openPdfjs(it.file);
      const pages = doc.numPages;
      let thumb: string | null = null;
      try {
        const page = await doc.getPage(1);
        const canvas = await renderPage(page, scaleForEdge(page, 220));
        thumb = URL.createObjectURL(await canvasToBlob(canvas, "image/jpeg", 0.75));
        thumbs.current.add(thumb);
      } catch {
        /* thumbnail is optional */
      }
      void closePdf(doc);
      setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, pages, thumb } : x)));
    } catch (e) {
      setItems((cur) => cur.map((x) => (x.id === it.id ? { ...x, error: friendlyError(e, "Couldn't open this PDF.") } : x)));
    }
  };

  const add = (files: File[]) => {
    const pdfs = files.filter(isPdf);
    if (pdfs.length < files.length) toast.error("Only PDF files can be merged.", { description: "To turn photos into a PDF, use Make PDF." });
    const next = pdfs.map((file) => ({ id: nextId("pdf"), file, pages: null, thumb: null }));
    setItems((cur) => [...cur, ...next]);
    next.forEach((it) => void inspect(it));
    if (next.length) haptic("tick");
  };

  const move = (from: number, to: number) => setItems((cur) => moveItem(cur, from, to));
  const { itemProps, dragging, over } = useDragReorder(move);

  const merge = async () => {
    const usable = items.filter((i) => !i.error);
    if (usable.length < 2) return toast.error("Add at least two PDFs to merge.");
    setBusy(0);
    try {
      const { PDFDocument } = await loadPdfLib();
      const out = await PDFDocument.create();
      out.setProducer("Snapdeft");
      for (let i = 0; i < usable.length; i++) {
        const it = usable[i];
        let src;
        try {
          src = await PDFDocument.load(await it.file.arrayBuffer());
        } catch (e) {
          throw new Error(`${it.file.name}: ${friendlyError(e, "couldn't be read.")}`);
        }
        const copied = await out.copyPages(src, src.getPageIndices());
        copied.forEach((p) => out.addPage(p));
        setBusy((i + 1) / usable.length);
      }
      const blob = toPdfBlob(await out.save({ useObjectStreams: true }));
      const fileName = `${safeFileName(name.trim() || "Merged")}.pdf`;
      await deliverResult(blob, fileName, "scanner", { kind: "merge", pages: out.getPageCount() });
    } catch (e) {
      haptic("error");
      toast.error(friendlyError(e, "Couldn't merge these PDFs."));
    } finally {
      setBusy(null);
    }
  };

  if (!items.length) {
    return (
      <Dropzone
        accept="application/pdf,.pdf"
        multiple
        onFiles={add}
        testId="merge-dropzone"
        icon={<Combine className="h-6 w-6" />}
        title="Add PDFs to merge"
        subtitle="Pick two or more PDFs, drag them into order, merge into one. Free · runs on your device."
      />
    );
  }

  const totalPages = items.reduce((n, i) => n + (i.pages ?? 0), 0);

  return (
    <div className="space-y-5">
      <ol className="space-y-2" aria-label="PDFs in merge order">
        {items.map((it, i) => (
          <li
            key={it.id}
            data-testid="merge-item"
            {...itemProps(i)}
            className={cn(
              "flex items-center gap-3 rounded-[18px] border bg-surface p-2.5 pe-1.5 transition",
              dragging === i && "opacity-40",
              over === i && dragging !== i ? "border-accent ring-4 ring-accent/15" : "border-line",
            )}
          >
            <GripVertical className="hidden h-5 w-5 shrink-0 cursor-grab text-ink-3 sm:block" aria-hidden />
            <span className="grid h-16 w-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-surface-2">
              {it.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview
                <img src={it.thumb} alt="" className="h-full w-full object-cover" draggable={false} />
              ) : (
                <FileText className="h-5 w-5 text-ink-3" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-ink" title={it.file.name}>
                <span className="me-1.5 text-ink-3">{i + 1}.</span>
                {it.file.name}
              </p>
              <p className={cn("text-sm", it.error ? "text-danger" : "text-ink-2")}>
                {it.error ?? `${formatBytes(it.file.size)}${it.pages !== null ? ` · ${it.pages} page${it.pages === 1 ? "" : "s"}` : " · reading…"}`}
              </p>
            </div>
            <IconBtn label={`Move ${it.file.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
              <ArrowUp className="h-4 w-4" />
            </IconBtn>
            <IconBtn label={`Move ${it.file.name} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
              <ArrowDown className="h-4 w-4" />
            </IconBtn>
            <IconBtn label={`Remove ${it.file.name}`} danger onClick={() => setItems((cur) => cur.filter((x) => x.id !== it.id))}>
              <Trash className="h-4 w-4" />
            </IconBtn>
          </li>
        ))}
      </ol>

      <Dropzone
        accept="application/pdf,.pdf"
        multiple
        onFiles={add}
        testId="merge-add"
        className="min-h-0 flex-row gap-3 p-4"
        icon={<FilePlus className="h-5 w-5" />}
        title="Add more PDFs"
      />

      <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <label htmlFor="merge-name" className="text-sm font-medium text-ink">
          File name
        </label>
        <Input id="merge-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Merged" className="sm:w-64" maxLength={100} />
      </div>

      {busy !== null ? (
        <Busy label="Merging…" value={busy} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={merge} disabled={items.filter((i) => !i.error).length < 2} data-testid="merge-run">
            <Combine className="h-5 w-5" /> Merge {items.filter((i) => !i.error).length} PDFs{totalPages ? ` · ${totalPages} pages` : ""}
          </Button>
          <Button variant="ghost" onClick={() => setItems([])}>
            Clear
          </Button>
        </div>
      )}
    </div>
  );
}
