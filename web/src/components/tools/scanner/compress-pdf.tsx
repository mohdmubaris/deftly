"use client";
import { Download, Minimize2, RefreshCw } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Segmented } from "@/components/ui/segmented";
import { deliverResult } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { Busy, FileSummary, OptionRow, SizeCompare } from "./common";
import { baseName, compressPdf, friendlyError, isPdf } from "./pdf";

type Level = "strong" | "balanced" | "light";
const LEVELS: Record<Level, { quality: number; dpi: number; label: string; hint: string }> = {
  strong: { quality: 0.5, dpi: 110, label: "Smallest", hint: "Best for sharing on chat apps. Fine print may soften." },
  balanced: { quality: 0.7, dpi: 150, label: "Balanced", hint: "Good for email and most documents." },
  light: { quality: 0.85, dpi: 200, label: "Best quality", hint: "Sharp text and photos, smaller savings." },
};

export function CompressPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<Level>("balanced");
  const [quality, setQuality] = useState(70);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; kept: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);

  const pick = (files: File[]) => {
    const f = files[0];
    if (!f || !isPdf(f)) return void toast.error("Please choose a PDF file.");
    setFile(f);
    setResult(null);
  };

  const run = async () => {
    if (!file) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setProgress(0);
    setResult(null);
    try {
      const blob = await compressPdf(file, { quality: quality / 100, dpi: LEVELS[level].dpi, onProgress: setProgress, signal: ctrl.signal });
      const kept = blob.size >= file.size;
      const out = kept ? file : blob;
      const name = `${baseName(file.name)}${kept ? "" : " (compressed)"}.pdf`;
      setResult({ blob: out, name, kept });
      haptic("success");
      if (kept) toast.info("This PDF is already well optimised", { description: "Re-compressing made it bigger, so we kept your original." });
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        haptic("error");
        toast.error(friendlyError(e, "Couldn't compress this PDF."));
      }
    } finally {
      setProgress(null);
      abort.current = null;
    }
  };

  if (!file) {
    return (
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={pick}
        testId="compress-dropzone"
        icon={<Minimize2 className="h-6 w-6" />}
        title="Add a PDF to compress"
        subtitle="Great for scans and photo-heavy PDFs. Free · runs on your device."
      />
    );
  }

  return (
    <div className="space-y-5">
      <FileSummary file={file} onClear={() => (abort.current?.abort(), setFile(null), setResult(null))} />
      <div className="card space-y-4 p-5">
        <OptionRow label="Compression">
          <div data-testid="compress-level">
            <Segmented
              ariaLabel="Compression level"
              value={level}
              onChange={(v) => {
                setLevel(v);
                setQuality(Math.round(LEVELS[v].quality * 100));
                setResult(null);
              }}
              options={(Object.keys(LEVELS) as Level[]).map((k) => ({ value: k, label: LEVELS[k].label }))}
            />
          </div>
        </OptionRow>
        <p className="text-sm text-ink-2">{LEVELS[level].hint}</p>
        <OptionRow label={`Image quality · ${quality}%`} htmlFor="compress-quality">
          <input
            id="compress-quality"
            type="range"
            min={30}
            max={95}
            step={5}
            value={quality}
            onChange={(e) => {
              setQuality(Number(e.target.value));
              setResult(null);
            }}
            className="w-full accent-[var(--accent)] sm:w-64"
            data-testid="compress-quality"
          />
        </OptionRow>
        <p className="text-xs text-ink-3">Pages are re-drawn as images, so text in the compressed copy can&apos;t be selected or searched.</p>
      </div>

      {progress !== null ? (
        <Busy label={`Compressing… ${Math.round(progress * 100)}%`} value={progress} onCancel={() => abort.current?.abort()} />
      ) : result ? (
        <div className="card space-y-4 p-5" data-testid="compress-result">
          <p className="font-semibold text-ink">{result.kept ? "📄 Already as small as it gets" : "🎉 Your PDF is lighter"}</p>
          <SizeCompare before={file.size} after={result.blob.size} className="text-lg" />
          <div className="flex flex-wrap gap-3">
            <Button size="lg" onClick={() => deliverResult(result.blob, result.name, "scanner", { kind: "compress" })} data-testid="compress-download">
              <Download className="h-5 w-5" /> Download
            </Button>
            <Button variant="secondary" size="lg" onClick={run}>
              <RefreshCw className="h-4 w-4" /> Try again
            </Button>
          </div>
        </div>
      ) : (
        <Button size="lg" onClick={run} data-testid="compress-run">
          <Minimize2 className="h-5 w-5" /> Compress PDF
        </Button>
      )}
    </div>
  );
}
