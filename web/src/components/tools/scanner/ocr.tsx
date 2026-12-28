"use client";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Copy, Download, FileText, Image as ImageIcon, ScanText, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AiBadge } from "@/components/site/ai-badge";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { canvasToBlob, deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { formatBytes } from "@/lib/utils/format";
import { Busy, FreeNote, OptionRow, toastAiError } from "./common";
import { joinPages } from "./logic";
import { baseName, blobToBase64, decodeImage, friendlyError, isPdf, openPdfjs, renderPage, scaleForEdge, closePdf } from "./pdf";

type Lang = "eng" | "ara" | "both";
const TESS_LANGS: Record<Lang, string[]> = { eng: ["eng"], ara: ["ara"], both: ["ara", "eng"] };
const API_LANGS: Record<Lang, string[]> = { eng: ["en"], ara: ["ar"], both: ["ar", "en"] };
const AI_MAX_PAGES = 10;
const MB = 1024 * 1024;

type Source = { kind: "images"; files: File[] } | { kind: "pdf"; file: File; pages: number };

/** Draws one page/image of the source to a canvas whose long edge is ≤ maxEdge. */
async function pageCanvas(src: Source, index: number, maxEdge: number, pdf: PDFDocumentProxy | null): Promise<HTMLCanvasElement> {
  if (src.kind === "pdf") {
    const page = await pdf!.getPage(index + 1);
    const c = await renderPage(page, Math.min(4, scaleForEdge(page, maxEdge)));
    page.cleanup();
    return c;
  }
  const img = await decodeImage(src.files[index]).catch(() => {
    throw new Error(`${src.files[index].name} can't be opened in this browser.`);
  });
  try {
    const s = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * s));
    c.height = Math.max(1, Math.round(img.height * s));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img.source, 0, 0, c.width, c.height);
    return c;
  } finally {
    img.close();
  }
}

const countOf = (s: Source) => (s.kind === "pdf" ? s.pages : s.files.length);

export function OcrTool() {
  const { config } = useConfig();
  const { getToken } = useAuth();
  const [source, setSource] = useState<Source | null>(null);
  const [lang, setLang] = useState<Lang>("both");
  const [progress, setProgress] = useState<{ label: string; value: number | null } | null>(null);
  const [text, setText] = useState("");
  const [via, setVia] = useState<"local" | "ai" | null>(null);
  const cancel = useRef<(() => void) | null>(null);

  useEffect(() => () => cancel.current?.(), []);

  const pick = async (files: File[]) => {
    const pdf = files.find(isPdf);
    try {
      if (pdf) {
        if (files.length > 1) toast.message("Reading the PDF only", { description: "Add images separately, or one PDF at a time." });
        const doc = await openPdfjs(pdf);
        const pages = doc.numPages;
        void closePdf(doc);
        setSource({ kind: "pdf", file: pdf, pages });
      } else {
        const imgs = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif|avif|webp)$/i.test(f.name));
        if (!imgs.length) return void toast.error("Choose photos, images or a PDF.");
        setSource({ kind: "images", files: imgs });
      }
      setText("");
      setVia(null);
    } catch (e) {
      toast.error(friendlyError(e));
    }
  };

  const runLocal = async () => {
    if (!source) return;
    const total = countOf(source);
    let cancelled = false;
    let worker: Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>> | null = null;
    let pdf: PDFDocumentProxy | null = null;
    cancel.current = () => {
      cancelled = true;
      void worker?.terminate();
    };
    let current = 0;
    setProgress({ label: "Getting the text reader ready…", value: null });
    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker(TESS_LANGS[lang], 1, {
        // Secu28: engine code comes from our own origin, never a public CDN (CWE-829). Only language data is downloaded.
        workerPath: "/vendor/tesseract/worker.min.js",
        corePath: `${window.location.origin}/vendor/tesseract`,
        logger: (m) => {
          if (m.status === "recognizing text") setProgress({ label: `Reading ${total > 1 ? `page ${current + 1} of ${total}` : "text"}…`, value: (current + m.progress) / total });
          else if (/load|initializ/i.test(m.status)) setProgress({ label: "Downloading language data (first time only)…", value: null });
        },
      });
      if (cancelled) return;
      if (source.kind === "pdf") pdf = await openPdfjs(source.file);
      const texts: string[] = [];
      for (current = 0; current < total; current++) {
        if (cancelled) return;
        const canvas = await pageCanvas(source, current, 2400, pdf);
        const { data } = await worker.recognize(canvas);
        canvas.width = canvas.height = 0;
        texts.push(data.text);
        setText(joinPages(texts));
      }
      setVia("local");
      haptic("success");
      if (texts.join("").trim()) toast.success("Text found 🎉");
      else toast.message("No text found 🤔", { description: "Try a sharper photo, or the other language setting." });
    } catch (e) {
      if (!cancelled) {
        haptic("error");
        toast.error(friendlyError(e, "Couldn't read the text. Check your connection the first time (language data downloads once)."));
      }
    } finally {
      void worker?.terminate();
      void closePdf(pdf);
      cancel.current = null;
      setProgress(null);
    }
  };

  const runAi = async () => {
    if (!source) return;
    const total = Math.min(countOf(source), AI_MAX_PAGES);
    const ctrl = new AbortController();
    cancel.current = () => ctrl.abort();
    let pdf: PDFDocumentProxy | null = null;
    setProgress({ label: "Preparing…", value: 0 });
    try {
      if (source.kind === "pdf") pdf = await openPdfjs(source.file);
      const texts: string[] = [];
      for (let i = 0; i < total; i++) {
        setProgress({ label: `Enhanced reading ${total > 1 ? `page ${i + 1} of ${total}` : ""}…`, value: i / total });
        const canvas = await pageCanvas(source, i, 2000, pdf);
        let blob = await canvasToBlob(canvas, "image/jpeg", 0.9);
        if (blob.size > 4.5 * MB) blob = await canvasToBlob(canvas, "image/jpeg", 0.7);
        canvas.width = canvas.height = 0;
        const limit = Math.min(5, config.limits.maxUploadMb) * MB;
        if (blob.size > limit) throw new Error(`Page ${i + 1} is too large to send (${formatBytes(blob.size)}; limit ${formatBytes(limit)}).`);
        const image = await blobToBase64(blob);
        const res = await api<{ text: string; language: string }>("/api/v1/ai/ocr", {
          body: { image, mediaType: "image/jpeg", languages: API_LANGS[lang] },
          token: getToken,
          signal: ctrl.signal,
        });
        texts.push(res.text ?? "");
        setText(joinPages(texts));
      }
      setVia("ai");
      haptic("success");
      if (countOf(source) > AI_MAX_PAGES) toast.message(`Enhanced reading covered the first ${AI_MAX_PAGES} pages`, { description: "Use the on-device reader for the rest." });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      haptic("error");
      toastAiError(e instanceof ApiClientError ? e : new Error(friendlyError(e, "Enhanced reading failed. Try again.")), "Enhanced reading failed. Try again.");
    } finally {
      void closePdf(pdf);
      cancel.current = null;
      setProgress(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      haptic("tick");
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy — select the text and copy it manually.");
    }
  };

  const download = () => {
    if (!source) return;
    const name = source.kind === "pdf" ? source.file.name : source.files[0].name;
    void deliverResult(new Blob([text], { type: "text/plain;charset=utf-8" }), `${baseName(name)} (text).txt`, "scanner", { kind: "ocr" });
  };

  if (!source) {
    return (
      <Dropzone
        accept="image/*,.heic,.heif,application/pdf,.pdf"
        multiple
        onFiles={pick}
        testId="ocr-dropzone"
        icon={<ScanText className="h-6 w-6" />}
        title="Add a photo, scan or PDF"
        subtitle="Reads English and Arabic right here in your browser. Language data downloads once."
      />
    );
  }

  const n = countOf(source);
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-[12px] border border-line bg-surface p-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-accent/10 text-accent">
          {source.kind === "pdf" ? <FileText className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{source.kind === "pdf" ? source.file.name : source.files.length === 1 ? source.files[0].name : `${source.files.length} images`}</p>
          <p className="text-sm text-ink-2">
            {n} page{n === 1 ? "" : "s"}
            {n > 30 ? " · this may take a few minutes" : ""}
          </p>
        </div>
        <button
          type="button"
          aria-label="Remove file"
          onClick={() => {
            cancel.current?.();
            setSource(null);
            setText("");
          }}
          className="grid h-10 w-10 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="card space-y-4 p-5">
        <OptionRow label="Language">
          <div data-testid="ocr-language">
            <Segmented
              ariaLabel="Text language"
              value={lang}
              onChange={setLang}
              options={[
                { value: "eng", label: "English" },
                { value: "ara", label: "العربية" },
                { value: "both", label: "Both" },
              ]}
            />
          </div>
        </OptionRow>
        {progress ? (
          <Busy label={progress.label} value={progress.value} onCancel={() => cancel.current?.()} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={runLocal} data-testid="ocr-run">
              <ScanText className="h-5 w-5" /> Read text
            </Button>
            <FreeNote />
          </div>
        )}
      </div>

      <SignInGate enabled={config.features.aiOcr} what="enhanced AI OCR">
        <div className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-2 font-semibold text-ink">
              <Sparkles className="h-4 w-4 text-accent" /> Enhanced AI OCR <AiBadge credits={1} />
            </p>
            <p className="text-sm text-ink-2">
              Better with handwriting, tables and mixed Arabic/English. 1 credit per page. Sends {n > 1 ? `up to ${Math.min(n, AI_MAX_PAGES)} page images` : "the image"} securely for reading only — nothing is stored.
            </p>
          </div>
          <Button variant="secondary" onClick={runAi} disabled={!!progress} data-testid="ocr-ai">
            <Sparkles className="h-4 w-4" /> Enhanced read
          </Button>
        </div>
      </SignInGate>

      {(text || via) && (
        <div className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-ink">
              Text {via === "ai" ? <span className="text-sm font-normal text-ink-2">· enhanced</span> : null}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={copy} disabled={!text} data-testid="ocr-copy">
                <Copy className="h-4 w-4" /> Copy
              </Button>
              <Button size="sm" onClick={download} disabled={!text} data-testid="ocr-download">
                <Download className="h-4 w-4" /> .txt
              </Button>
            </div>
          </div>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} dir="auto" rows={14} className="font-mono text-sm" aria-label="Recognised text" data-testid="ocr-text" />
        </div>
      )}
    </div>
  );
}
