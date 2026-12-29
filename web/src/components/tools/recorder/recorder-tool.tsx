"use client";
import {
  Bookmark as BookmarkIcon,
  BookmarkPlus,
  ChevronDown,
  Copy,
  Download,
  FileDown,
  FileText,
  Languages,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash,
  TriangleExclamationPoint,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { AiBadge } from "@/components/site/ai-badge";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Field, Input, Select } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { deliverResult, downloadBlob } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { keepInBrowser, saveLocalFile } from "@/lib/client/local-store";
import { cn } from "@/lib/utils/cn";
import { formatBytes, safeFileName } from "@/lib/utils/format";
import { bookmarkLabel, shiftBookmarks, SUMMARY_CREDITS, transcriptionCredits, exceedsUploadLimit, extensionForMime, extensionFromName, formatTimestamp, mbToBytes, titleFromFileName, type Bookmark } from "./recorder-utils";
import { SummaryView } from "./summary-view";
import { TrimPanel, type TrimResult } from "./trim-panel";
import {
  buildExportModel,
  namedSegments,
  normalizeSummary,
  normalizeTranscript,
  renameSpeaker,
  toHtml,
  toMarkdown,
  toTxt,
  transcriptPlain,
  type SpeakerNames,
  type SummaryResult,
  type TranscriptResult,
} from "./transcript";
import { TranscriptView } from "./transcript-view";
import { useRecorder, type FinishedRecording } from "./use-recorder";
import { Waveform } from "./waveform";

interface Clip {
  blob: Blob;
  url: string;
  mime: string;
  ext: string;
  durationSec: number | null;
  source: "recording" | "upload";
  bookmarks: Bookmark[];
  /** formatted when the clip was created (never during render) */
  createdLabel: string;
}

type Language = "auto" | "en" | "ar";
type Kind = "meeting" | "lecture" | "note";
type Busy = null | "transcribe" | "summarize" | "docx";

const AUDIO_EXTS = ["m4a", "mp3", "wav", "webm", "ogg", "oga", "opus", "mp4", "aac", "flac"];
const ACCEPT = "audio/*,.m4a,.mp3,.wav,.webm,.ogg,.opus,.mp4,.aac,.flac";

const nowLabel = () => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(Date.now());

function probeDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const a = new Audio();
    a.preload = "metadata";
    const finish = (v: number | null) => {
      window.clearTimeout(timer);
      a.onloadedmetadata = null;
      a.onerror = null;
      a.removeAttribute("src");
      resolve(v);
    };
    const timer = window.setTimeout(() => finish(null), 5000);
    a.onloadedmetadata = () => finish(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : null);
    a.onerror = () => finish(null);
    a.src = url;
  });
}

/** Clipboard fallback for browsers/frames where the async Clipboard API is blocked. Keeps the HTML flavour too. */
function legacyCopy(text: string, html: string): boolean {
  const onCopy = (e: ClipboardEvent) => {
    e.clipboardData?.setData("text/plain", text);
    e.clipboardData?.setData("text/html", html);
    e.preventDefault();
  };
  const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.addEventListener("copy", onCopy);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.removeEventListener("copy", onCopy);
    ta.remove();
    prev?.focus();
  }
}

/** Friendly AI error toast; the daily-credit limit gets its own message with a link to Plus. */
function showAiError(e: unknown, fallback: string) {
  if (e instanceof ApiClientError && (e.code === "rate_limited" || e.status === 429)) {
    toast.error(
      <span>
        You&apos;ve used today&apos;s free AI credits 😅 — they reset at midnight UTC, or get more with{" "}
        <Link href="/pricing" className="font-semibold text-accent underline underline-offset-2">
          Plus
        </Link>
        .
      </span>,
    );
    return;
  }
  toast.error(e instanceof ApiClientError ? e.message : fallback);
}

function SelectBox({ children, ...props }: ComponentProps<typeof Select>) {
  return (
    <div className="relative">
      <Select {...props}>{children}</Select>
      <ChevronDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
    </div>
  );
}

function Working({ label, hint, onCancel }: { label: string; hint: string; onCancel?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center" aria-live="polite">
      <LensLoader size={48} label={label} />
      <p className="font-semibold text-ink">{label}</p>
      <p className="max-w-sm text-sm text-ink-2">{hint}</p>
      <Progress value={null} className="max-w-xs" label={label} />
      {onCancel && (
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  );
}

function ConfirmBar({ text, confirmLabel, cancelLabel, onConfirm, onCancel, testId }: { text: ReactNode; confirmLabel: string; cancelLabel: string; onConfirm: () => void; onCancel: () => void; testId: string }) {
  return (
    <div role="alertdialog" aria-label={confirmLabel} className="mt-5 flex flex-col items-center gap-3 rounded-[18px] border border-danger/30 bg-danger/8 p-4 text-center sm:flex-row sm:text-start">
      <TriangleExclamationPoint aria-hidden className="h-5 w-5 shrink-0 text-danger" />
      <p className="flex-1 text-sm text-ink">{text}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={onCancel} autoFocus>
          {cancelLabel}
        </Button>
        <Button size="sm" variant="danger" onClick={onConfirm} data-testid={testId}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}

export function RecorderTool() {
  const { config } = useConfig();
  const { getToken } = useAuth();

  const [mode, setMode] = useState<"record" | "upload">("record");
  const [clip, setClip] = useState<Clip | null>(null);
  const [title, setTitle] = useState("");
  const [titleEdited, setTitleEdited] = useState(false);
  const [keptAudio, setKeptAudio] = useState(false);
  const [beforeTrim, setBeforeTrim] = useState<{ clip: Omit<Clip, "url">; kept: boolean } | null>(null);
  const [confirm, setConfirm] = useState<null | "discard" | "new">(null);
  const [currentTime, setCurrentTime] = useState(0);
  const playerRef = useRef<HTMLAudioElement>(null);
  const fixDurationRef = useRef(false);

  const [aiTab, setAiTab] = useState<"transcript" | "summary">("transcript");
  const [language, setLanguage] = useState<Language>("auto");
  const [diarize, setDiarize] = useState(true);
  const [kind, setKind] = useState<Kind>("meeting");
  const [transcript, setTranscript] = useState<TranscriptResult | null>(null);
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const [names, setNames] = useState<SpeakerNames>({});
  const [done, setDone] = useState<boolean[]>([]);
  const [busy, setBusy] = useState<Busy>(null);
  const abortRef = useRef<AbortController | null>(null);

  const resetAi = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(null);
    setTranscript(null);
    setSummary(null);
    setNames({});
    setDone([]);
    setAiTab("transcript");
    setCurrentTime(0);
  };

  const onFinish = useCallback(async ({ blob, mime, durationSec, bookmarks }: FinishedRecording) => {
    const ext = extensionForMime(mime);
    const createdLabel = nowLabel();
    const name = `Recording ${createdLabel}`;
    abortRef.current?.abort();
    setBeforeTrim(null);
    setClip({ blob, url: URL.createObjectURL(blob), mime, ext, durationSec, source: "recording", bookmarks, createdLabel });
    setTitle(name);
    setTitleEdited(false);
    setTranscript(null);
    setSummary(null);
    setNames({});
    setDone([]);
    setAiTab("transcript");
    setCurrentTime(0);
    setConfirm(null);
    const kept = await saveLocalFile(blob, `${safeFileName(name, "recording")}.${ext}`, "recorder", {
      kind: "recording",
      durationSec,
      bookmarks: bookmarks.map((b) => ({ t: b.t, label: b.label })),
    });
    setKeptAudio(kept);
    haptic("success");
    toast.success("Recording saved 🎙️", {
      description: kept ? "Kept in this browser only — see My files. Download it to keep a copy." : "Download it to keep it. Nothing was kept online.",
    });
  }, []);

  const rec = useRecorder(onFinish);
  const live = rec.phase === "recording" || rec.phase === "paused";

  // Free the object URL when the clip changes or the page unmounts.
  useEffect(() => {
    const url = clip?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [clip?.url]);

  // Cancel any AI request still in flight when leaving the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Tab title shows the live timer (restored afterwards).
  useEffect(() => {
    if (!live) return;
    const original = document.title;
    return () => {
      document.title = original;
    };
  }, [live]);
  useEffect(() => {
    if (live) document.title = `${rec.phase === "paused" ? "❚❚ Paused" : "● Recording"} ${formatTimestamp(rec.elapsed / 1000)} · Snapdeft`;
  }, [live, rec.phase, rec.elapsed]);

  /* ───────────── capture ───────────── */

  const startRecording = async () => {
    setConfirm(null);
    try {
      await rec.start();
      haptic("heavy");
    } catch (e) {
      haptic("error");
      toast.error((e as Error).message || "Recording couldn't start.");
    }
  };

  const stopRecording = () => {
    haptic("heavy");
    rec.stop();
  };

  const discardRecording = () => {
    rec.discard();
    setConfirm(null);
    haptic("tick");
    toast("Recording discarded");
  };

  const addBookmark = () => {
    const t = rec.bookmark();
    if (t !== null) haptic("tick");
  };

  const onUpload = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const ext = extensionFromName(f.name) || extensionForMime(f.type, "");
    const isAudio = f.type.startsWith("audio/") || f.type === "video/mp4" || f.type === "video/webm" || AUDIO_EXTS.includes(ext);
    if (!isAudio) {
      haptic("error");
      toast.error("That doesn't look like an audio file. Try M4A, MP3, WAV, WebM or OGG.");
      return;
    }
    const url = URL.createObjectURL(f);
    const durationSec = await probeDuration(url);
    abortRef.current?.abort();
    setBeforeTrim(null);
    setClip({ blob: f, url, mime: f.type || `audio/${ext}`, ext: ext || "webm", durationSec, source: "upload", bookmarks: [], createdLabel: nowLabel() });
    setTitle(titleFromFileName(f.name));
    setTitleEdited(true);
    setKeptAudio(false);
    setConfirm(null);
    resetAi();
    haptic("success");
  };

  const startOver = () => {
    resetAi();
    setBeforeTrim(null);
    setClip(null);
    setTitle("");
    setKeptAudio(false);
    setConfirm(null);
  };

  /* ───────────── trim (free, on device) ───────────── */

  const applyTrim = ({ blob, durationSec, start, end }: TrimResult) => {
    if (!clip) return;
    const { url: _old, ...rest } = clip;
    void _old;
    setBeforeTrim({ clip: rest, kept: keptAudio });
    setClip({ ...clip, blob, url: URL.createObjectURL(blob), mime: "audio/wav", ext: "wav", durationSec, bookmarks: shiftBookmarks(clip.bookmarks, start, end) });
    setKeptAudio(false);
    resetAi();
    haptic("success");
    toast.success("Trimmed ✂️", { description: `Now ${formatTimestamp(durationSec)} long. Download it to keep the trimmed version.` });
  };

  const undoTrim = () => {
    if (!beforeTrim) return;
    setClip({ ...beforeTrim.clip, url: URL.createObjectURL(beforeTrim.clip.blob) });
    setKeptAudio(beforeTrim.kept);
    setBeforeTrim(null);
    resetAi();
    toast("Trim undone ↩️");
  };

  /* ───────────── playback ───────────── */

  const seek = useCallback((t: number) => {
    const a = playerRef.current;
    if (!a) return;
    a.currentTime = Math.max(0, t);
    void a.play().catch(() => undefined);
  }, []);

  const downloadAudio = async () => {
    if (!clip) return;
    const name = `${safeFileName(title, "recording")}.${clip.ext}`;
    if (keptAudio) {
      downloadBlob(clip.blob, name);
      haptic("success");
      toast.success("Downloaded ⬇️", { description: "Saved to your Downloads. It's also kept in this browser — see My files." });
      return;
    }
    const kept = await deliverResult(clip.blob, name, "recorder", { kind: "recording", durationSec: clip.durationSec, bookmarks: clip.bookmarks.map((b) => ({ t: b.t, label: b.label })) });
    setKeptAudio(kept);
  };

  /* ───────────── AI ───────────── */

  const maxMb = config.limits.maxUploadMb;
  const tooBig = clip ? exceedsUploadLimit(clip.blob.size, maxMb) : false;
  const transcribeCredits = transcriptionCredits(clip?.durationSec);

  const cancelAi = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(null);
  };

  const keepText = async (md: string, suffix: string, meta: Record<string, unknown>) => {
    if (!keepInBrowser()) return false;
    return saveLocalFile(new Blob([md], { type: "text/markdown;charset=utf-8" }), `${safeFileName(title, "recording")} - ${suffix}.md`, "recorder", meta);
  };

  const transcribe = async () => {
    if (!clip || busy) return;
    if (tooBig) {
      haptic("error");
      toast.error(`This recording is ${formatBytes(clip.blob.size)}. Transcription accepts up to ${maxMb} MB — try a shorter clip.`);
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy("transcribe");
    try {
      const form = new FormData();
      form.append("audio", new File([clip.blob], `${safeFileName(title, "recording")}.${clip.ext}`, { type: clip.blob.type || clip.mime }));
      form.append("language", language);
      form.append("diarize", String(diarize));
      if (clip.durationSec) form.append("durationSec", String(Math.round(clip.durationSec)));
      const result = normalizeTranscript(await api<unknown>("/api/v1/ai/transcribe", { form, token: getToken, signal: ac.signal }));
      setTranscript(result);
      setNames({});
      setSummary(null);
      setDone([]);
      if (!result.text) {
        toast("No speech found 🤫", { description: "Try a recording where someone is speaking clearly." });
        return;
      }
      haptic("success");
      const kept = await keepText(
        toMarkdown(buildExportModel({ title, dateLabel: clip.createdLabel, durationSec: clip.durationSec, transcript: result, summary: null, speakerNames: {}, bookmarks: clip.bookmarks })),
        "transcript",
        { kind: "transcript", language: result.language },
      );
      toast.success("Transcript ready ✨", { description: kept ? "Kept in this browser only — see My files." : "Nothing was kept online." });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      haptic("error");
      showAiError(e, "Couldn't transcribe this recording. Please try again.");
    } finally {
      if (abortRef.current === ac) {
        abortRef.current = null;
        setBusy(null);
      }
    }
  };

  const summarize = async () => {
    if (!clip || !transcript || busy) return;
    const text = transcriptPlain(transcript, names).slice(0, 200_000);
    if (!text.trim()) {
      toast.error("There's no speech to summarise yet.");
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy("summarize");
    try {
      const body = { transcript: text, kind, ...(transcript.segments.length ? { segments: namedSegments(transcript.segments, names).slice(0, 20_000) } : {}) };
      const result = normalizeSummary(await api<unknown>("/api/v1/ai/summarize", { body, token: getToken, signal: ac.signal }));
      const nextDone = result.actionItems.map(() => false);
      setSummary(result);
      setDone(nextDone);
      const nextTitle = !titleEdited && result.title ? result.title : title;
      if (nextTitle !== title) setTitle(nextTitle);
      haptic("success");
      const kept = await keepText(
        toMarkdown(buildExportModel({ title: nextTitle, dateLabel: clip.createdLabel, durationSec: clip.durationSec, transcript, summary: result, speakerNames: names, done: nextDone, bookmarks: clip.bookmarks })),
        "notes",
        { kind: "summary", language: result.language ?? null },
      );
      toast.success("Summary ready ✅", { description: kept ? "Kept in this browser only — see My files." : "Nothing was kept online." });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      haptic("error");
      showAiError(e, "Couldn't summarise this transcript. Please try again.");
    } finally {
      if (abortRef.current === ac) {
        abortRef.current = null;
        setBusy(null);
      }
    }
  };

  /* ───────────── export ───────────── */

  const exportModel = () =>
    buildExportModel({ title, dateLabel: clip?.createdLabel, durationSec: clip?.durationSec, transcript, summary, speakerNames: names, done, bookmarks: clip?.bookmarks });

  const exportAs = async (fmt: "txt" | "md" | "docx") => {
    const m = exportModel();
    let blob: Blob | null = null;
    if (fmt === "txt") blob = new Blob([toTxt(m)], { type: "text/plain;charset=utf-8" });
    else if (fmt === "md") blob = new Blob([toMarkdown(m)], { type: "text/markdown;charset=utf-8" });
    else {
      setBusy("docx");
      try {
        const { buildDocx } = await import("./docx-export");
        blob = await buildDocx(m);
      } catch {
        toast.error("Couldn't create the Word file. Try .txt or .md instead.");
      } finally {
        setBusy(null);
      }
    }
    if (!blob) return;
    downloadBlob(blob, `${safeFileName(title, "recording")}.${fmt}`);
    haptic("success");
    toast.success("Downloaded ⬇️", { description: "Saved to your Downloads." });
  };

  const copyAll = async () => {
    const m = exportModel();
    const txt = toTxt(m);
    const html = toHtml(m);
    const copied = () => {
      haptic("success");
      toast.success("Copied 📋", { description: "Paste into Notes, Google Docs or an email." });
    };
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([txt], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
      } else await navigator.clipboard.writeText(txt);
      copied();
    } catch {
      if (legacyCopy(txt, html)) copied();
      else toast.error("Couldn't copy here. Use the .txt export instead.");
    }
  };

  /* ───────────── render ───────────── */

  const status =
    rec.phase === "starting"
      ? "Waiting for the microphone…"
      : rec.phase === "recording"
        ? `Recording · ${formatBytes(rec.bytes)}`
        : rec.phase === "paused"
          ? "Paused — tap resume to carry on"
          : "Tap the red button to start";
  const nearLimit = config.features.transcription && rec.bytes > mbToBytes(maxMb) * 0.9;

  return (
    <div className="space-y-6">
      {!clip ? (
        <section className="card p-5 sm:p-6" aria-label="Recorder">
          {rec.phase === "idle" && (
            <Segmented
              ariaLabel="Record or upload"
              className="mx-auto w-fit"
              value={mode}
              onChange={setMode}
              options={[
                { value: "record", label: "Record", icon: <Mic className="h-4 w-4" /> },
                { value: "upload", label: "Upload a file", icon: <Upload className="h-4 w-4" /> },
              ]}
            />
          )}

          {mode === "upload" && rec.phase === "idle" ? (
            <Dropzone
              className="mt-5"
              accept={ACCEPT}
              onFiles={onUpload}
              testId="rec-upload"
              title="Drop an audio file"
              subtitle="Voice memos, WhatsApp voice notes, Zoom or lecture audio — M4A, MP3, WAV, WebM, OGG or MP4."
              icon={<Upload className="h-6 w-6" />}
            />
          ) : (
            <div className="mt-5">
              <div className="rounded-[28px] bg-surface-2/60 px-3 py-2">
                <Waveform analyser={rec.analyser} running={rec.phase === "recording"} />
              </div>

              <div className="mt-5 text-center">
                <div role="timer" aria-label="Recording time" data-testid="rec-timer" className="font-mono text-5xl font-medium tabular-nums tracking-tight text-ink sm:text-6xl">
                  {formatTimestamp(rec.elapsed / 1000)}
                </div>
                <p className="mt-1 flex items-center justify-center gap-2 text-sm text-ink-2" aria-live="polite">
                  {rec.phase === "recording" && (
                    <span className="relative flex h-2.5 w-2.5" aria-hidden>
                      <span className="absolute inset-0 animate-ripple rounded-full bg-danger" />
                      <span className="relative h-2.5 w-2.5 rounded-full bg-danger" />
                    </span>
                  )}
                  {status}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-center gap-5 sm:gap-8">
                {live ? (
                  <Button variant="secondary" size="icon" className="h-12 w-12" aria-label="Discard recording" data-testid="rec-discard" onClick={() => setConfirm("discard")}>
                    <Trash className="h-5 w-5" />
                  </Button>
                ) : (
                  <span className="h-12 w-12" aria-hidden />
                )}

                {live ? (
                  <button
                    type="button"
                    onClick={stopRecording}
                    aria-label="Stop and save recording"
                    data-testid="rec-stop"
                    className={cn(
                      "grid h-24 w-24 place-items-center rounded-full bg-danger text-white shadow-[0_14px_40px_-14px_var(--danger)] transition active:scale-95",
                      rec.phase === "recording" && "animate-breathe",
                    )}
                  >
                    <Square className="h-8 w-8 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRecording}
                    disabled={rec.phase === "starting"}
                    aria-label="Start recording"
                    data-testid="rec-record"
                    className="grid h-24 w-24 animate-breathe place-items-center rounded-full bg-danger text-white shadow-[0_14px_40px_-14px_var(--danger)] transition hover:brightness-110 active:scale-95 disabled:opacity-70"
                  >
                    {rec.phase === "starting" ? <LensLoader size={36} label="Starting the microphone" /> : <Mic className="h-10 w-10" />}
                  </button>
                )}

                {live ? (
                  <Button
                    variant="secondary"
                    size="icon"
                    className="h-12 w-12"
                    aria-label={rec.phase === "paused" ? "Resume recording" : "Pause recording"}
                    data-testid="rec-pause"
                    onClick={() => {
                      haptic("tick");
                      if (rec.phase === "paused") rec.resume();
                      else rec.pause();
                    }}
                  >
                    {rec.phase === "paused" ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
                  </Button>
                ) : (
                  <span className="h-12 w-12" aria-hidden />
                )}
              </div>

              {live && (
                <div className="mt-5 flex justify-center">
                  <Button variant="ghost" size="sm" onClick={addBookmark} data-testid="rec-bookmark">
                    <BookmarkPlus className="h-4 w-4" /> Bookmark this moment
                  </Button>
                </div>
              )}

              {nearLimit && (
                <p className="mt-3 text-center text-sm text-warning" role="status">
                  Long recording — transcription accepts files up to {maxMb} MB.
                </p>
              )}

              {rec.bookmarks.length > 0 && (
                <ul className="mx-auto mt-4 max-w-md space-y-2" aria-label="Bookmarks">
                  {rec.bookmarks.map((b) => (
                    <li key={b.id} className="flex items-center gap-2">
                      <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-accent/10 px-2.5 font-mono text-xs font-semibold tabular-nums text-accent">
                        <BookmarkIcon className="h-3.5 w-3.5" /> {formatTimestamp(b.t)}
                      </span>
                      <Input
                        value={b.label}
                        onChange={(e) => rec.labelBookmark(b.id, e.target.value)}
                        placeholder="Add a note (optional)"
                        aria-label={`Note for bookmark at ${formatTimestamp(b.t)}`}
                        data-testid="rec-bookmark-label"
                        className="h-9 text-sm"
                      />
                      <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label={`Remove bookmark at ${formatTimestamp(b.t)}`} onClick={() => rec.removeBookmark(b.id)}>
                        <X className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}

              {confirm === "discard" && live && (
                <ConfirmBar
                  text="Discard this recording? It can't be undone."
                  confirmLabel="Discard"
                  cancelLabel="Keep recording"
                  onCancel={() => setConfirm(null)}
                  onConfirm={discardRecording}
                  testId="rec-discard-confirm"
                />
              )}

              {rec.phase === "idle" && (
                <p className="mt-6 text-center text-xs text-ink-3">Tip: add bookmarks while you record to jump back to key moments later.</p>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="card p-5 sm:p-6" aria-label="Your recording">
          <Field label="Name" htmlFor="rec-title">
            <Input
              id="rec-title"
              value={title}
              maxLength={100}
              dir="auto"
              data-testid="rec-rename"
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleEdited(true);
              }}
            />
          </Field>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-2">
            {clip.durationSec ? <span>{formatTimestamp(clip.durationSec)}</span> : null}
            <span aria-hidden>·</span>
            <span>{formatBytes(clip.blob.size)}</span>
            <span aria-hidden>·</span>
            <span className="">{clip.ext}</span>
            {keptAudio && <Badge tone="success">Kept in this browser</Badge>}
          </div>

          <audio
            ref={playerRef}
            src={clip.url}
            controls
            preload="metadata"
            data-testid="rec-player"
            aria-label="Recording playback"
            className="mt-4 w-full"
            onLoadedMetadata={(e) => {
              // MediaRecorder WebM files have no duration header: seek to the end once so the bar works.
              const a = e.currentTarget;
              if (!Number.isFinite(a.duration)) {
                fixDurationRef.current = true;
                a.currentTime = 1e101;
              }
            }}
            onTimeUpdate={(e) => {
              const a = e.currentTarget;
              if (fixDurationRef.current) {
                fixDurationRef.current = false;
                a.currentTime = 0;
                return;
              }
              setCurrentTime(a.currentTime);
            }}
          />

          {clip.bookmarks.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-medium text-ink">Bookmarks</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {clip.bookmarks.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => seek(b.t)}
                    data-testid="rec-bookmark-chip"
                    className="inline-flex items-center gap-1.5 rounded-full bg-accent/10 px-3 py-1.5 text-sm font-semibold text-accent transition hover:bg-accent hover:text-accent-ink"
                  >
                    <BookmarkIcon className="h-3.5 w-3.5" />
                    <span dir="auto">{bookmarkLabel(b, i)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <TrimPanel key={clip.url} blob={clip.blob} url={clip.url} onTrimmed={applyTrim} />
          {beforeTrim && (
            <Button variant="ghost" size="sm" className="mt-2" onClick={undoTrim} data-testid="rec-trim-undo">
              <RotateCcw className="h-4 w-4" /> Undo trim
            </Button>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={downloadAudio} data-testid="rec-download-audio">
              <Download className="h-4 w-4" /> Download audio
            </Button>
            <Button variant="secondary" onClick={() => setConfirm("new")} data-testid="rec-new">
              <RotateCcw className="h-4 w-4" /> New recording
            </Button>
          </div>

          {confirm === "new" && (
            <ConfirmBar
              text={keptAudio ? "Start over? This recording stays in My files." : "Start over? Download this recording first if you want to keep it."}
              confirmLabel="Start over"
              cancelLabel="Cancel"
              onCancel={() => setConfirm(null)}
              onConfirm={startOver}
              testId="rec-new-confirm"
            />
          )}
        </section>
      )}

      {clip && (
        <section className="card p-5 sm:p-6" aria-label="Transcript and summary">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-medium tracking-[-0.02em] text-ink">
              <Sparkles className="h-5 w-5 text-accent" /> Transcript &amp; summary
            </h2>
            <Segmented
              ariaLabel="Transcript or summary"
              value={aiTab}
              onChange={setAiTab}
              options={[
                { value: "transcript", label: "Transcript", icon: <FileText className="h-4 w-4" /> },
                { value: "summary", label: "Summary", icon: <Sparkles className="h-4 w-4" /> },
              ]}
            />
          </div>

          <div className="mt-5">
            {aiTab === "transcript" ? (
              <SignInGate enabled={config.features.transcription} what="transcription">
                {busy === "transcribe" ? (
                  <Working label="Transcribing…" hint="Longer recordings take a little longer. You can keep listening meanwhile." onCancel={cancelAi} />
                ) : (
                  <div className="space-y-5">
                    {transcript && <TranscriptView transcript={transcript} names={names} onRename={(label, name) => setNames((n) => renameSpeaker(n, label, name))} onSeek={seek} currentTime={currentTime} />}
                    {transcript ? (
                      <details className="group rounded-[18px] border border-line p-4">
                        <summary className="cursor-pointer text-sm font-semibold text-ink-2 hover:text-ink">Transcribe again with different options</summary>
                        <div className="mt-4">
                          <TranscribeForm
                            language={language}
                            setLanguage={setLanguage}
                            diarize={diarize}
                            setDiarize={setDiarize}
                            onTranscribe={transcribe}
                            tooBig={tooBig}
                            size={clip.blob.size}
                            maxMb={maxMb}
                            credits={transcribeCredits}
                            again
                          />
                        </div>
                      </details>
                    ) : (
                      <TranscribeForm language={language} setLanguage={setLanguage} diarize={diarize} setDiarize={setDiarize} onTranscribe={transcribe} tooBig={tooBig} size={clip.blob.size} maxMb={maxMb} credits={transcribeCredits} />
                    )}
                  </div>
                )}
              </SignInGate>
            ) : (
              <SignInGate enabled={config.features.summaries} what="AI summaries">
                {!transcript ? (
                  <div className="rounded-[18px] bg-surface-2 p-6 text-center">
                    <p className="font-semibold text-ink">📝 Transcribe first</p>
                    <p className="mt-1 text-sm text-ink-2">The summary and action items are made from the transcript.</p>
                    <Button className="mt-4" size="sm" variant="secondary" onClick={() => setAiTab("transcript")}>
                      <FileText className="h-4 w-4" /> Go to transcript
                    </Button>
                  </div>
                ) : busy === "summarize" ? (
                  <Working label="Summarising…" hint="Pulling out the key points and who agreed to do what." onCancel={cancelAi} />
                ) : (
                  <div className="space-y-5">
                    {summary && <SummaryView summary={summary} names={names} done={done} onToggle={(i) => setDone((d) => d.map((v, j) => (j === i ? !v : v)))} />}
                    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-end", summary && "border-t border-line pt-5")}>
                      <Field label="This recording is a…" htmlFor="rec-kind" className="sm:w-60">
                        <SelectBox id="rec-kind" data-testid="rec-kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                          <option value="meeting">Meeting</option>
                          <option value="lecture">Lecture or class</option>
                          <option value="note">Voice note</option>
                        </SelectBox>
                      </Field>
                      <Button size={summary ? "md" : "lg"} variant={summary ? "secondary" : "primary"} onClick={summarize} data-testid="rec-summarize">
                        <Sparkles className="h-4 w-4" /> {summary ? "Summarise again" : "Summarise"} <AiBadge credits={SUMMARY_CREDITS} />
                      </Button>
                    </div>
                  </div>
                )}
              </SignInGate>
            )}
          </div>

          {transcript && (transcript.text || transcript.segments.length > 0) && (
            <div className="mt-6 border-t border-line pt-5">
              <p className="font-semibold text-ink">Export</p>
              <p className="mt-0.5 text-sm text-ink-2">Includes the summary and action items when you have them, with the speaker names you set.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => exportAs("txt")} data-testid="rec-export-txt">
                  <FileText className="h-4 w-4" /> Text (.txt)
                </Button>
                <Button variant="secondary" size="sm" onClick={() => exportAs("md")} data-testid="rec-export-md">
                  <FileDown className="h-4 w-4" /> Markdown (.md)
                </Button>
                <Button variant="secondary" size="sm" onClick={() => exportAs("docx")} disabled={busy === "docx"} data-testid="rec-export-docx">
                  {busy === "docx" ? <LensLoader size={16} label="Creating Word file" /> : <FileDown className="h-4 w-4" />} Word (.docx)
                </Button>
                <Button variant="secondary" size="sm" onClick={copyAll} data-testid="rec-copy">
                  <Copy className="h-4 w-4" /> Copy for Notes / Google Docs
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function TranscribeForm({
  language,
  setLanguage,
  diarize,
  setDiarize,
  onTranscribe,
  tooBig,
  size,
  maxMb,
  credits,
  again,
}: {
  language: Language;
  setLanguage: (l: Language) => void;
  diarize: boolean;
  setDiarize: (v: boolean) => void;
  onTranscribe: () => void;
  tooBig: boolean;
  size: number;
  maxMb: number;
  credits: number | null;
  again?: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Language" htmlFor={again ? "rec-lang-again" : "rec-lang"}>
          <SelectBox id={again ? "rec-lang-again" : "rec-lang"} data-testid="rec-language" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            <option value="auto">Detect automatically</option>
            <option value="en">English</option>
            <option value="ar">Arabic — العربية</option>
          </SelectBox>
        </Field>
        <div className="rounded-[14px] border border-line px-3.5 py-3 sm:self-end" data-testid="rec-diarize">
          <Switch checked={diarize} onChange={setDiarize} label="Speaker labels" description="Tell voices apart (Speaker 1, Speaker 2…)" />
        </div>
      </div>
      {tooBig && (
        <p className="flex items-start gap-2 rounded-[18px] bg-warning/12 p-3 text-sm text-ink" role="alert">
          <TriangleExclamationPoint className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          This recording is {formatBytes(size)}. Transcription accepts up to {maxMb} MB — record or upload a shorter clip.
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button size={again ? "md" : "lg"} variant={again ? "secondary" : "primary"} onClick={onTranscribe} disabled={tooBig} data-testid="rec-transcribe">
          <Languages className="h-4 w-4" /> {again ? "Transcribe again" : "Transcribe"} <AiBadge credits={credits ?? undefined} />
        </Button>
        <p className="text-xs text-ink-3">
          {credits ? `About ${credits} AI credit${credits === 1 ? "" : "s"} (1 per started 10 minutes). ` : "1 AI credit per started 10 minutes of audio. "}
          Sends this audio securely for transcription only — nothing is stored. Up to {maxMb} MB.
        </p>
      </div>
    </div>
  );
}
