"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { CalendarDays, ChevronLeft, ChevronRight, Download, PenLine, Signature, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { Busy, FileSummary, nextId } from "./common";
import { clampRect, fracRectToPdf, type FracRect } from "./logic";
import { PdfPageView } from "./page-view";
import { baseName, friendlyError, isPdf, loadPdfLib, openPdfjs, toPdfBlob, closePdf } from "./pdf";
import { SignatureCreator, textToStamp, type StampImage } from "./signature-pad";

interface Stamp {
  id: string;
  kind: "signature" | "date";
  page: number;
  rect: FracRect;
  img: StampImage;
}

interface DragState {
  id: string;
  mode: "move" | "resize";
  startX: number;
  startY: number;
  rect: FracRect;
  boxW: number;
  boxH: number;
}

export function SignPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [aspects, setAspects] = useState<Record<number, number>>({});
  const [sig, setSig] = useState<StampImage | null>(null);
  const [stamps, setStamps] = useState<Stamp[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const drag = useRef<DragState | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const set = urls.current;
    return () => set.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  useEffect(() => () => void closePdf(doc), [doc]);

  const pick = async (files: File[]) => {
    const f = files[0];
    if (!f || !isPdf(f)) return void toast.error("Please choose a PDF file.");
    setLoading(true);
    try {
      const d = await openPdfjs(f);
      setFile(f);
      setDoc(d);
      setPage(1);
      setStamps([]);
      setSelected(null);
      setAspects({});
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  const track = (img: StampImage) => {
    urls.current.add(img.url);
    return img;
  };

  const sizeFor = (img: StampImage, w: number, p = page): FracRect => {
    const aspect = aspects[p] ?? 0.7071;
    return { x: 0, y: 0, w, h: w * (img.height / img.width) * aspect };
  };

  const addStamp = (kind: Stamp["kind"], img: StampImage, at?: { x: number; y: number }) => {
    const base = sizeFor(img, kind === "signature" ? 0.32 : 0.2);
    const cx = at?.x ?? 0.5;
    const cy = at?.y ?? (kind === "signature" ? 0.78 : 0.86);
    const rect = clampRect({ ...base, x: cx - base.w / 2, y: cy - base.h / 2 });
    const s: Stamp = { id: nextId("stamp"), kind, page, rect, img };
    setStamps((cur) => [...cur, s]);
    setSelected(s.id);
    haptic("tick");
  };

  const addSignature = () => {
    if (!sig) return void toast.message("Create your signature first", { description: "Draw it or type it above." });
    addStamp("signature", sig);
  };

  const addDate = async () => {
    const text = new Date().toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    const img = await textToStamp(text, '"Helvetica Neue", Helvetica, Arial, system-ui, sans-serif', "#111114", 64);
    if (img) addStamp("date", track(img));
  };

  const onPagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    const sel = stamps.find((s) => s.id === selected && s.page === page);
    if (sel) {
      setStamps((cur) => cur.map((s) => (s.id === sel.id ? { ...s, rect: clampRect({ ...s.rect, x: at.x - s.rect.w / 2, y: at.y - s.rect.h / 2 }) } : s)));
    } else if (sig) {
      addStamp("signature", sig, at);
    } else {
      toast.message("Create your signature first", { description: "Draw it or type it above, then tap the page." });
    }
  };

  const startDrag = (e: ReactPointerEvent<HTMLElement>, s: Stamp, mode: DragState["mode"]) => {
    e.stopPropagation();
    e.preventDefault();
    const box = (e.currentTarget.closest("[data-page-overlay]") as HTMLElement | null)?.getBoundingClientRect();
    if (!box) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* synthetic or already-released pointer */
    }
    setSelected(s.id);
    drag.current = { id: s.id, mode, startX: e.clientX, startY: e.clientY, rect: s.rect, boxW: box.width, boxH: box.height };
  };

  const onDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / d.boxW;
    const dy = (e.clientY - d.startY) / d.boxH;
    setStamps((cur) =>
      cur.map((s) => {
        if (s.id !== d.id) return s;
        if (d.mode === "move") return { ...s, rect: clampRect({ ...d.rect, x: d.rect.x + dx, y: d.rect.y + dy }) };
        const w = Math.max(0.05, Math.min(1 - d.rect.x, d.rect.w + dx));
        const h = sizeFor(s.img, w, s.page).h;
        return { ...s, rect: clampRect({ ...d.rect, w, h }) };
      }),
    );
  };
  const endDrag = () => {
    drag.current = null;
  };

  const nudge = (e: KeyboardEvent<HTMLDivElement>, s: Stamp) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    let rect = s.rect;
    if (e.key === "ArrowLeft") rect = { ...rect, x: rect.x - step };
    else if (e.key === "ArrowRight") rect = { ...rect, x: rect.x + step };
    else if (e.key === "ArrowUp") rect = { ...rect, y: rect.y - step };
    else if (e.key === "ArrowDown") rect = { ...rect, y: rect.y + step };
    else if (e.key === "+" || e.key === "=" || e.key === "-") {
      const w = Math.max(0.05, Math.min(1, rect.w * (e.key === "-" ? 0.9 : 1.1)));
      rect = { ...rect, w, h: sizeFor(s.img, w, s.page).h };
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      setStamps((cur) => cur.filter((x) => x.id !== s.id));
      setSelected(null);
      return;
    } else return;
    e.preventDefault();
    setStamps((cur) => cur.map((x) => (x.id === s.id ? { ...x, rect: clampRect(rect) } : x)));
  };

  const apply = async () => {
    if (!file || !stamps.length) return;
    setBusy(true);
    try {
      const { PDFDocument, degrees } = await loadPdfLib();
      const pdf = await PDFDocument.load(await file.arrayBuffer());
      const embedded = new Map<StampImage, Awaited<ReturnType<typeof pdf.embedPng>>>();
      for (const s of stamps) {
        const p = pdf.getPage(s.page - 1);
        let img = embedded.get(s.img);
        if (!img) {
          img = await pdf.embedPng(new Uint8Array(await s.img.blob.arrayBuffer()));
          embedded.set(s.img, img);
        }
        const cb = p.getCropBox();
        const at = fracRectToPdf(s.rect, { x0: cb.x, y0: cb.y, width: cb.width, height: cb.height, rotation: p.getRotation().angle });
        p.drawImage(img, { x: at.x, y: at.y, width: at.width, height: at.height, rotate: degrees(at.rotate) });
      }
      const blob = toPdfBlob(await pdf.save());
      await deliverResult(blob, `${baseName(file.name)} (signed).pdf`, "scanner", { kind: "sign" });
    } catch (e) {
      haptic("error");
      toast.error(friendlyError(e, "Couldn't sign this PDF."));
    } finally {
      setBusy(false);
    }
  };

  if (!file || !doc) {
    return loading ? (
      <Busy label="Opening PDF…" />
    ) : (
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={pick}
        testId="sign-dropzone"
        icon={<Signature className="h-6 w-6" />}
        title="Add a PDF to sign"
        subtitle="Draw or type your signature, then tap where it goes. Free · runs on your device."
      />
    );
  }

  const pageStamps = stamps.filter((s) => s.page === page);

  return (
    <div className="space-y-5">
      <FileSummary
        file={file}
        detail={`${doc.numPages} page${doc.numPages === 1 ? "" : "s"}`}
        onClear={() => {
          setFile(null);
          setDoc(null);
          setStamps([]);
        }}
      />

      <div className="card p-5">
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-ink">
          <PenLine className="h-4 w-4 text-accent" /> 1 · Your signature
        </h3>
        <SignatureCreator
          current={sig}
          onReady={(img) => {
            setSig(track(img));
            haptic("success");
            toast.success("Signature ready ✍️", { description: "Now tap the page where it should go." });
          }}
        />
      </div>

      <div className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold text-ink">2 · Place it</h3>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={addSignature} data-testid="sign-add">
              <Signature className="h-4 w-4" /> Add signature
            </Button>
            <Button size="sm" variant="secondary" onClick={addDate} data-testid="sign-add-date">
              <CalendarDays className="h-4 w-4" /> Add date
            </Button>
          </div>
        </div>
        <p className="text-sm text-ink-2">Tap the page to place your signature. Drag to move it, pull the corner to resize. With a stamp selected, use arrow keys to nudge and + / − to resize.</p>

        <div className="mx-auto max-w-[760px]">
          <PdfPageView
            doc={doc}
            pageNumber={page}
            onAspect={(a) => setAspects((cur) => (cur[page] === a ? cur : { ...cur, [page]: a }))}
            overlayProps={{ onPointerDown: onPagePointerDown, className: "cursor-crosshair touch-none", "data-testid": "sign-preview", "data-page-overlay": "" }}
          >
            {pageStamps.map((s) => {
              const active = s.id === selected;
              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={0}
                  data-testid="sign-stamp"
                  aria-label={`${s.kind === "date" ? "Date" : "Signature"} on page ${s.page}. Arrow keys move, plus and minus resize, Delete removes.`}
                  onPointerDown={(e) => startDrag(e, s, "move")}
                  onPointerMove={onDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onFocus={() => setSelected(s.id)}
                  onKeyDown={(e) => nudge(e, s)}
                  className={cn(
                    "absolute cursor-move touch-none select-none rounded-md outline-none",
                    active ? "ring-2 ring-accent ring-offset-1" : "hover:ring-1 hover:ring-accent/60",
                  )}
                  style={{ left: `${s.rect.x * 100}%`, top: `${s.rect.y * 100}%`, width: `${s.rect.w * 100}%`, height: `${s.rect.h * 100}%` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- local stamp preview */}
                  <img src={s.img.url} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain" />
                  {active && (
                    <>
                      <button
                        type="button"
                        aria-label="Remove"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => {
                          setStamps((cur) => cur.filter((x) => x.id !== s.id));
                          setSelected(null);
                        }}
                        className="absolute -right-3 -top-3 grid h-7 w-7 place-items-center rounded-full bg-danger text-white shadow"
                      >
                        <X className="h-4 w-4" />
                      </button>
                      <span
                        aria-hidden
                        onPointerDown={(e) => startDrag(e, s, "resize")}
                        onPointerMove={onDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        className="absolute -bottom-2.5 -right-2.5 h-5 w-5 cursor-nwse-resize rounded-full border-2 border-white bg-accent shadow"
                      />
                    </>
                  )}
                </div>
              );
            })}
          </PdfPageView>
        </div>

        {doc.numPages > 1 && (
          <div className="flex items-center justify-center gap-3">
            <Button variant="secondary" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />
            </Button>
            <span className="min-w-28 text-center text-sm font-medium text-ink" aria-live="polite">
              Page {page} of {doc.numPages}
            </span>
            <Button variant="secondary" size="icon" aria-label="Next page" disabled={page >= doc.numPages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-5 w-5 rtl:-scale-x-100" />
            </Button>
          </div>
        )}
      </div>

      {busy ? (
        <Busy label="Signing…" />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={apply} disabled={!stamps.length} data-testid="sign-apply">
            <Download className="h-5 w-5" /> Sign &amp; download
          </Button>
          <span className="text-sm text-ink-2">
            {stamps.length ? `${stamps.length} item${stamps.length > 1 ? "s" : ""} placed` : "Nothing placed yet"}
          </span>
        </div>
      )}
    </div>
  );
}
