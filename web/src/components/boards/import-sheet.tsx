"use client";
import { FileText, ImagePlus, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { importResult, MAX_SHOTS, type ImportMode, type ImportResult } from "@/lib/boards/import";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { exportText, isExport, shotFrom } from "@/lib/client/board-import";
import { useConfig } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";

const MODES: { id: ImportMode; label: string; hint: string }[] = [
  { id: "same", label: "Same as it is", hint: "Same sections, words, ticks and colours" },
  { id: "better", label: "Make it better", hint: "Tidied and grouped, nothing lost" },
];

/** Rebuilds a board from screenshots or an export of Notion, Trello, Miro or any other app. */
export function ImportSheet({ onDone }: { onDone: (r: ImportResult) => void }) {
  const { getToken } = useAuth();
  const { config } = useConfig();
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<ImportMode>("same");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<{ text: string; plans: boolean } | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);

  const add = (list: File[]) => {
    const good = list.filter((f) => f.type.startsWith("image/") || isExport(f.name));
    const next = [...files, ...good];
    const shots = next.filter((f) => f.type.startsWith("image/")).slice(0, MAX_SHOTS);
    const docs = next.filter((f) => !f.type.startsWith("image/")).slice(-1);
    setFiles([...shots, ...docs]);
    setError(good.length < list.length ? { text: "Use screenshots, or an export as ZIP, Markdown, CSV, HTML, JSON or text.", plans: false } : next.length > shots.length + docs.length ? { text: `Up to ${MAX_SHOTS} screenshots and one export at a time.`, plans: false } : null);
  };
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])];
      if (f.length) (e.preventDefault(), add(f));
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });

  const run = async () => {
    setError(null);
    setBusy("Reading your files");
    stop.current = new AbortController();
    try {
      const images = await Promise.all(files.filter((f) => f.type.startsWith("image/")).map(shotFrom));
      const doc = files.find((f) => !f.type.startsWith("image/"));
      const { text, cut } = doc ? await exportText(doc) : { text: "", cut: false };
      setBusy(cut ? "Building your board from the first part of this long export" : "Building your board. This can take up to a minute");
      onDone(importResult.parse(await api("/api/v1/ai/board-import", { body: { mode, images, text }, token: getToken, signal: stop.current.signal })));
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const code = e instanceof ApiClientError ? e.code : "";
      setError({ text: e instanceof ApiClientError || (e instanceof Error && e.name === "Error") ? e.message : "That didn't work. Please try again.", plans: code === "rate_limited" || code === "forbidden" });
      setBusy("");
    }
  };

  const credits = config.credits.boardImport;
  return (
    <div data-testid="board-import">
      <h2 className="flex items-center gap-2 pe-10 text-lg font-semibold text-ink">
        <Sparkles className="h-5 w-5 text-accent" strokeWidth={1.75} /> Bring in a board
      </h2>
      <p className="mt-1 text-[15px] leading-6 text-ink-2">Give AI a screenshot or an export from Notion, Trello, Miro or any other app. It builds the same board here, and you can change everything after.</p>
      {!config.features.aiBoards ? (
        <p className="mt-4 rounded-[18px] bg-surface-2 p-4 text-[15px] leading-6 text-ink" data-testid="board-import-off">This is coming soon.</p>
      ) : busy ? (
        <div className="grid h-64 place-items-center text-center" aria-live="polite">
          <div>
            <LensLoader className="mx-auto" />
            <p className="mx-auto mt-3 max-w-64 text-sm text-ink-2">{busy}</p>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => (e.preventDefault(), setOver(false), add([...e.dataTransfer.files]))}
            className={cn("mt-4 flex w-full flex-col items-center gap-2 rounded-[22px] border-2 border-dashed p-6 text-center transition-colors", over ? "border-accent bg-accent/8" : "border-line-strong bg-surface hover:border-accent")}
          >
            <ImagePlus className="h-7 w-7 text-accent" strokeWidth={1.5} />
            <span className="text-[15px] font-medium text-ink">Choose screenshots or an export</span>
            <span className="text-xs leading-4 text-ink-2">Drop or paste them here too. ZIP, Markdown, CSV, HTML and JSON work.</span>
          </button>
          <input ref={input} type="file" multiple hidden accept="image/*,.zip,.md,.markdown,.csv,.html,.htm,.txt,.json" data-testid="import-files" onChange={(e) => (add([...(e.target.files ?? [])]), (e.target.value = ""))} />
          {files.length > 0 && (
            <ul className="mt-3 grid gap-1.5" aria-label="Chosen files">
              {files.map((f, n) => (
                <li key={n} className="flex h-11 items-center gap-2.5 rounded-[14px] border border-line bg-surface ps-3">
                  <FileText className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{f.name}</span>
                  <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((x) => x !== f))} className="grid h-11 w-11 place-items-center text-ink-2 hover:text-ink"><X className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="How to build it">
            {MODES.map((m) => (
              <button key={m.id} type="button" data-testid={`import-${m.id}`} aria-pressed={mode === m.id} onClick={() => setMode(m.id)} className={cn("rounded-[18px] border p-3.5 text-start transition-colors", mode === m.id ? "border-accent bg-accent/8" : "border-line bg-surface hover:border-line-strong")}>
                <span className="block text-sm font-medium text-ink">{m.label}</span>
                <span className="mt-0.5 block text-xs leading-4 text-ink-2">{m.hint}</span>
              </button>
            ))}
          </div>
          {error && (
            <div role="alert" className="mt-4 rounded-[18px] bg-warning/12 p-3.5 text-sm leading-5 text-ink">
              {error.text}
              {error.plans && <ButtonLink href="/pricing" size="sm" className="mt-3 flex w-fit">See plans</ButtonLink>}
            </div>
          )}
          <Button size="lg" className="mt-4 w-full" disabled={!files.length} data-testid="import-go" onClick={() => void run()}>Build my board</Button>
          <p className="mt-3 text-xs leading-5 text-ink-2">Uses {credits} AI credit{credits === 1 ? "" : "s"}. Your screenshots and the words in your export go to the AI for this only. We don&apos;t keep them.</p>
        </>
      )}
    </div>
  );
}
