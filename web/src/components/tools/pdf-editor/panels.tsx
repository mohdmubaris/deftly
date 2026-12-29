"use client";
import { Check, Copy, Download, FilePlus2, Files, Languages, Mail, MessageSquareText, RotateCcw, RotateCw, Scissors, Send, Share2, Shrink, Trash2, CopyPlus, HardDrive } from "lucide-react";
import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { AiBadge, Sparkle } from "@/components/site/ai-badge";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { toastAiError } from "@/components/tools/scanner/common";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { Switch } from "@/components/ui/switch";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { pageRot, renderToCanvas, type FieldValue, type FormField, type Source } from "./engine";
import { displaySize } from "./logic";
import type { PageRef } from "./model";

// ───────── Thumbnails ─────────

const Thumb = memo(function Thumb({ pageRef, src, number, active, onClick, root, drag }: { pageRef: PageRef; src: Source; number: number; active: boolean; onClick: () => void; root: RefObject<HTMLElement | null>; drag: Record<string, unknown> }) {
  const info = src.pages[pageRef.index];
  const rot = pageRot(info, pageRef);
  const d = displaySize(info.w, info.h, rot);
  const el = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { root: root.current, rootMargin: "300px" });
    io.observe(node);
    return () => io.disconnect();
  }, [root]);
  useEffect(() => {
    if (!seen) return;
    const job = renderToCanvas(src, pageRef.index, rot, 96);
    job.promise
      .then((off) => {
        const c = canvas.current;
        if (!off || !c) return;
        c.width = off.width;
        c.height = off.height;
        c.getContext("2d")?.drawImage(off, 0, 0);
      })
      .catch(() => undefined);
    return () => job.cancel();
  }, [seen, src, pageRef.index, rot]);
  return (
    <button
      ref={el}
      type="button"
      onClick={onClick}
      {...drag}
      aria-label={`Go to page ${number}`}
      aria-current={active ? "page" : undefined}
      data-testid="studio-thumb"
      className={cn("group flex shrink-0 flex-col items-center gap-1 rounded-[18px] p-1.5 transition", active ? "bg-accent/10" : "hover:bg-surface-2")}
    >
      <span className={cn("relative block w-[72px] overflow-hidden rounded-lg bg-white ring-1 transition lg:w-[96px]", active ? "ring-2 ring-accent" : "ring-line")} style={{ aspectRatio: `${d.w} / ${d.h}` }}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />
      </span>
      <span className={cn("text-xs font-semibold tabular-nums", active ? "text-accent" : "text-ink-3")}>{number}</span>
    </button>
  );
});

export function Thumbnails({
  pages,
  sources,
  current,
  onJump,
  onMove,
  className,
}: {
  pages: PageRef[];
  sources: Map<string, Source>;
  current: string | null;
  onJump: (id: string) => void;
  onMove: (from: number, to: number) => void;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  return (
    <div ref={root} className={cn("no-scrollbar overflow-auto", className)} data-testid="studio-thumbs">
      <div className="flex gap-1 p-2 lg:flex-col lg:items-center">
        {pages.map((p, i) => {
          const src = sources.get(p.src);
          if (!src) return null;
          const drag = {
            draggable: true,
            onDragStart: (e: React.DragEvent) => {
              setDragFrom(i);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/x-snapdeft-page", String(i));
            },
            onDragOver: (e: React.DragEvent) => {
              if (dragFrom !== null) e.preventDefault();
            },
            onDrop: (e: React.DragEvent) => {
              e.preventDefault();
              if (dragFrom !== null && dragFrom !== i) onMove(dragFrom, i);
              setDragFrom(null);
            },
            onDragEnd: () => setDragFrom(null),
          };
          return <Thumb key={p.id} pageRef={p} src={src} number={i + 1} active={current === p.id} onClick={() => onJump(p.id)} root={root} drag={drag} />;
        })}
      </div>
    </div>
  );
}

// ───────── Page tools ─────────

export interface PageActions {
  rotate: (delta: 90 | -90) => void;
  duplicate: () => void;
  remove: () => void;
  insertBlank: () => void;
  addFiles: (files: File[]) => void;
  extract: (ranges: string) => void;
  split: (ranges: string, every: number | null) => void;
  compress: (strong: boolean) => void;
  moveCurrent: (delta: -1 | 1) => void;
}

function Section({ title, children, hint }: { title: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <section className="space-y-2.5 rounded-[18px] border border-line bg-surface p-4">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {hint && <p className="text-xs text-ink-2">{hint}</p>}
      {children}
    </section>
  );
}

export function PagesPanel({ pageNumber, pageCount, actions, busy }: { pageNumber: number; pageCount: number; actions: PageActions; busy: boolean }) {
  const [ranges, setRanges] = useState("");
  const [splitMode, setSplitMode] = useState<"ranges" | "every">("every");
  const [every, setEvery] = useState(1);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-3" data-testid="studio-pages-panel">
      <Section title={`This page (${pageNumber} of ${pageCount})`} hint="Drag thumbnails to reorder. Every change can be undone.">
        <div className="grid grid-cols-4 gap-2">
          <IconAction label="Rotate left" onClick={() => actions.rotate(-90)} icon={<RotateCcw className="h-5 w-5" />} />
          <IconAction label="Rotate right" onClick={() => actions.rotate(90)} icon={<RotateCw className="h-5 w-5" />} />
          <IconAction label="Duplicate" onClick={actions.duplicate} icon={<CopyPlus className="h-5 w-5" />} />
          <IconAction label="Delete" onClick={actions.remove} icon={<Trash2 className="h-5 w-5" />} danger disabled={pageCount <= 1} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => actions.moveCurrent(-1)} disabled={pageNumber <= 1}>
            Move up
          </Button>
          <Button size="sm" variant="secondary" onClick={() => actions.moveCurrent(1)} disabled={pageNumber >= pageCount}>
            Move down
          </Button>
          <Button size="sm" variant="secondary" onClick={actions.insertBlank}>
            <FilePlus2 className="h-4 w-4" /> Blank page after
          </Button>
        </div>
      </Section>
      <Section title="Merge" hint="Add PDFs or photos — they go after this page.">
        <Button size="sm" variant="secondary" onClick={() => file.current?.click()} disabled={busy}>
          <Files className="h-4 w-4" /> Add PDFs or images
        </Button>
        <input
          ref={file}
          type="file"
          multiple
          accept="application/pdf,.pdf,image/*,.heic,.heif"
          className="sr-only"
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (fs.length) actions.addFiles(fs);
          }}
        />
      </Section>
      <Section title="Extract or split" hint="Pages like 1-3, 5, 8- · or odd / even / last">
        <div className="flex gap-2">
          <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="e.g. 1-3, 5" aria-label="Pages to extract" className="h-10" />
          <Button size="sm" className="h-10 shrink-0" onClick={() => actions.extract(ranges)} disabled={busy || !ranges.trim()}>
            <Download className="h-4 w-4" /> Extract
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
          <Select value={splitMode} onChange={(e) => setSplitMode(e.target.value as "ranges" | "every")} aria-label="How to split" className="h-10 w-auto">
            <option value="every">Split every</option>
            <option value="ranges">Split by the ranges above</option>
          </Select>
          {splitMode === "every" && (
            <>
              <Input type="number" min={1} max={500} value={every} onChange={(e) => setEvery(Math.max(1, Number(e.target.value) || 1))} className="h-10 w-20" aria-label="Pages per file" />
              <span>page{every === 1 ? "" : "s"}</span>
            </>
          )}
          <Button size="sm" variant="secondary" className="h-10" onClick={() => actions.split(ranges, splitMode === "every" ? every : null)} disabled={busy || (splitMode === "ranges" && !ranges.trim())}>
            <Scissors className="h-4 w-4" /> Split
          </Button>
        </div>
        <p className="text-xs text-ink-3">Separate files are bundled into one .zip.</p>
      </Section>
      <Section title="Compress" hint="Light keeps text selectable. Strong turns pages into images — best for scans.">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => actions.compress(false)} disabled={busy}>
            <Shrink className="h-4 w-4" /> Light
          </Button>
          <Button size="sm" variant="secondary" onClick={() => actions.compress(true)} disabled={busy}>
            <Shrink className="h-4 w-4" /> Strong
          </Button>
        </div>
      </Section>
    </div>
  );
}

function IconAction({ label, onClick, icon, danger, disabled }: { label: string; onClick: () => void; icon: React.ReactNode; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic("tick");
        onClick();
      }}
      disabled={disabled}
      className={cn(
        "flex min-h-16 flex-col items-center justify-center gap-1 rounded-[18px] border border-line bg-surface-2 text-[11px] font-semibold transition hover:border-accent/50 disabled:opacity-40",
        danger ? "text-danger" : "text-ink",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

// ───────── Forms ─────────

export function FormsPanel({
  fields,
  values,
  onChange,
  flatten,
  onFlatten,
}: {
  fields: FormField[];
  values: Record<string, FieldValue>;
  onChange: (name: string, v: FieldValue) => void;
  flatten: boolean;
  onFlatten: (v: boolean) => void;
}) {
  if (!fields.length) {
    return (
      <div className="rounded-[18px] border border-line bg-surface p-5 text-center" data-testid="studio-forms-empty">
        <p className="font-semibold text-ink">No fillable fields here</p>
        <p className="mt-1 text-sm text-ink-2">This PDF has no form fields. Use the Text tool to type anywhere on the page instead.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3" data-testid="studio-forms-panel">
      <div className="rounded-[18px] border border-line bg-surface p-4">
        <Switch checked={flatten} onChange={onFlatten} label="Flatten when saving" description="Locks the answers into the page so they can't be changed." />
      </div>
      <div className="space-y-3 rounded-[18px] border border-line bg-surface p-4">
        {fields.map((f) => {
          const id = `ff-${f.name}`;
          const v = values[f.name];
          return (
            <div key={f.name} className="space-y-1.5">
              {f.kind === "checkbox" ? (
                <label className="flex items-center gap-3 text-sm font-medium text-ink">
                  <input type="checkbox" checked={!!v} disabled={f.readOnly} onChange={(e) => onChange(f.name, e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
                  {f.label}
                </label>
              ) : (
                <>
                  <label htmlFor={id} className="block text-sm font-medium text-ink">
                    {f.label}
                  </label>
                  {f.kind === "text" ? (
                    f.multiline ? (
                      <Textarea id={id} value={String(v ?? "")} disabled={f.readOnly} onChange={(e) => onChange(f.name, e.target.value)} dir="auto" />
                    ) : (
                      <Input id={id} value={String(v ?? "")} disabled={f.readOnly} onChange={(e) => onChange(f.name, e.target.value)} dir="auto" />
                    )
                  ) : (
                    <Select id={id} value={String(v ?? "")} disabled={f.readOnly} onChange={(e) => onChange(f.name, e.target.value)}>
                      <option value="">—</option>
                      {(f.options ?? []).map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </Select>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-ink-3">Answers are written into the PDF when you save. Latin characters work in every form; other scripts depend on the form&apos;s font — if a field can&apos;t take them, use the Text tool.</p>
    </div>
  );
}

// ───────── AI ─────────

const LANGS = ["English", "Arabic", "French", "Spanish", "German", "Hindi", "Urdu", "Chinese", "Turkish", "Portuguese"];

type AiKind = "summary" | "ask" | "translate";
interface AiTurn {
  id: number;
  kind: AiKind;
  q: string;
  a: string;
  error?: boolean;
}

/** ✦ Summarise / Ask / Translate page — via the existing /api/v1/ai/pdf-chat endpoint (1 credit each). Only extracted text is sent. */
export function AiPanel({ docName, getDocText, getPageText, pageNumber }: { docName: string; getDocText: () => Promise<string>; getPageText: () => Promise<string>; pageNumber: number }) {
  const { config } = useConfig();
  return (
    <SignInGate enabled={config.features.aiChat} what="AI for PDFs">
      <AiInner docName={docName} getDocText={getDocText} getPageText={getPageText} pageNumber={pageNumber} />
    </SignInGate>
  );
}

function AiInner({ docName, getDocText, getPageText, pageNumber }: { docName: string; getDocText: () => Promise<string>; getPageText: () => Promise<string>; pageNumber: number }) {
  const { getToken } = useAuth();
  const { config } = useConfig();
  const [turns, setTurns] = useState<AiTurn[]>([]);
  const [q, setQ] = useState("");
  const [lang, setLang] = useState("English");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const seq = useRef(0);
  useEffect(() => () => abort.current?.abort(), []);

  const run = async (kind: AiKind, question: string) => {
    if (busy) return;
    const text = kind === "translate" ? `[Page ${pageNumber}]\n${await getPageText()}` : await getDocText();
    if (!text.replace(/\[Page \d+\]/g, "").trim()) {
      toast.error("There's no selectable text here", { description: "It's probably a scan. Try Scan & PDF → Read text first." });
      return;
    }
    if (text.length > config.limits.maxPdfChars) {
      toast.error("This document has too much text for AI", { description: `The limit is ${config.limits.maxPdfChars.toLocaleString()} characters.` });
      return;
    }
    const id = ++seq.current;
    setTurns((t) => [...t, { id, kind, q: question, a: "" }]);
    setBusy(true);
    const ctrl = new AbortController();
    abort.current = ctrl;
    const update = (fn: (t: AiTurn) => Partial<AiTurn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...fn(t) } : t)));
    const prompt =
      kind === "summary"
        ? "Summarise this document: start with a 2–3 sentence overview, then the key points as short bullets, then any dates, amounts or deadlines. Cite pages like [Page N]."
        : kind === "translate"
          ? `Translate this page into ${lang}. Reply with only the translation, keeping the paragraphs and lists.`
          : question;
    try {
      const res = await api<Response>("/api/v1/ai/pdf-chat", {
        body: { documentName: docName.slice(0, 200), documentText: text, messages: [{ role: "user", content: prompt.slice(0, 4000) }] },
        token: getToken,
        signal: ctrl.signal,
        raw: true,
      });
      if (!res.body) throw new Error("No answer came back. Please try again.");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = dec.decode(value, { stream: true });
        if (chunk) update((t) => ({ a: t.a + chunk }));
      }
      haptic("success");
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      haptic("error");
      const msg = toastAiError(e instanceof ApiClientError ? e : e, "The answer was interrupted. Please try again.");
      update((t) => (t.a ? {} : { a: msg, error: true }));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const copy = async (t: AiTurn) => {
    try {
      await navigator.clipboard.writeText(t.a);
      setCopied(t.id);
      haptic("tick");
      setTimeout(() => setCopied((c) => (c === t.id ? null : c)), 1500);
    } catch {
      toast.error("Couldn't copy — select the text instead.");
    }
  };

  return (
    <div className="space-y-3" data-testid="studio-ai-panel">
      <div className="grid gap-2">
        <Button variant="secondary" className="justify-start" onClick={() => run("summary", "Summary")} disabled={busy} data-testid="studio-ai-summary">
          <Sparkle className="h-4 w-4 text-accent" /> Summarise <AiBadge credits={1} className="ms-auto" />
        </Button>
        <div className="flex gap-2">
          <Select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Translate into" className="h-11 min-w-0 flex-1">
            {LANGS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </Select>
          <Button variant="secondary" onClick={() => run("translate", `Page ${pageNumber} → ${lang}`)} disabled={busy} className="shrink-0">
            <Languages className="h-4 w-4" /> Page {pageNumber}
          </Button>
        </div>
      </div>
      <div className="max-h-[50vh] space-y-3 overflow-y-auto" aria-live="polite">
        {turns.map((t) => (
          <div key={t.id} className="space-y-1.5">
            <p className="text-xs font-semibold text-ink-3">{t.kind === "summary" ? "Summary" : t.kind === "translate" ? `Translation · ${t.q}` : t.q}</p>
            <div className={cn("whitespace-pre-wrap rounded-[28px] border px-4 py-3 text-sm leading-relaxed", t.error ? "border-danger/30 text-danger" : "border-line bg-surface-2 text-ink")} dir="auto">
              {t.a || <LensLoader size={22} label="Thinking" />}
            </div>
            {t.a && !t.error && (
              <button type="button" onClick={() => copy(t)} className="inline-flex items-center gap-1 px-1 text-xs font-medium text-ink-2 hover:text-ink">
                {copied === t.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === t.id ? "Copied" : "Copy"}
              </button>
            )}
          </div>
        ))}
        {!turns.length && (
          <p className="rounded-[28px] bg-surface-2 px-4 py-3 text-sm text-ink-2">
            <MessageSquareText className="me-1 inline h-4 w-4" /> Ask anything about this PDF. Only its text is sent to answer you — the file itself stays on your device and nothing is stored.
          </p>
        )}
      </div>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = q.trim();
          if (!v) return;
          setQ("");
          void run("ask", v);
        }}
      >
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask this PDF…" aria-label="Ask this PDF" maxLength={4000} dir="auto" data-testid="studio-ai-input" />
        <Button type="submit" size="icon" className="h-11 w-11 shrink-0" aria-label="Ask (uses AI credits)" disabled={busy || !q.trim()}>
          <Send className="h-5 w-5 rtl:-scale-x-100" />
        </Button>
      </form>
      <p className="text-xs text-ink-3">
        <AiBadge credits={1} className="me-1" /> per answer. AI can make mistakes — check important details.
      </p>
    </div>
  );
}

// ───────── Send back / share ─────────

export function SendPanel({ onDownload, onShare, onEmail, onKeep, busy, canShare }: { onDownload: () => void; onShare: () => void; onEmail: () => void; onKeep: () => void; busy: boolean; canShare: boolean }) {
  return (
    <div className="space-y-3" data-testid="studio-send-panel">
      <div className="grid gap-2">
        <Button onClick={onDownload} disabled={busy} data-testid="studio-download">
          <Download className="h-4 w-4" /> Save PDF
        </Button>
        <Button variant="secondary" onClick={onShare} disabled={busy} data-testid="studio-share">
          <Share2 className="h-4 w-4" /> {canShare ? "Share…" : "Share (downloads on this browser)"}
        </Button>
        <Button variant="secondary" onClick={onEmail} disabled={busy}>
          <Mail className="h-4 w-4" /> Email it
        </Button>
        <Button variant="ghost" onClick={onKeep} disabled={busy}>
          <HardDrive className="h-4 w-4" /> Keep in this browser
        </Button>
      </div>
      <div className="space-y-1.5 rounded-[18px] border border-line bg-surface p-4 text-sm text-ink-2">
        <p className="font-semibold text-ink">Your file stays yours</p>
        <p>Everything happens on this device — the PDF is never uploaded to Snapdeft.</p>
        <p>Share sends it straight to WhatsApp, Mail, AirDrop, Nearby Share or another app. Email opens your mail app; attach the file you just saved.</p>
        <p>Want a backup? Save it to iCloud Drive, Google Drive, OneDrive or any drive app.</p>
      </div>
    </div>
  );
}
