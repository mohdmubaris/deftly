"use client";
import { Check, ClipboardPaste, Mic, RotateCcw, Square, Trash2, X } from "lucide-react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AiBadge, Sparkle } from "@/components/site/ai-badge";
import { Emoji3D } from "@/components/site/emoji3d";
import { useRecorder, type FinishedRecording } from "@/components/tools/recorder/use-recorder";
import { formatTimestamp, transcriptionCredits } from "@/components/tools/recorder/recorder-utils";
import { Waveform } from "@/components/tools/recorder/waveform";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { Segmented } from "@/components/ui/segmented";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { haptic } from "@/lib/client/haptics";
import { newNotesId, putNote, putTodos } from "@/lib/client/notes-db";
import { MAX_TASK_TEXT, type TasksResponse } from "@/lib/notes-tasks";
import { cn } from "@/lib/utils/cn";
import { DEFAULT_LIST_ID, makeNote, makeTodo, type Priority, type TodoList } from "./notes-model";
import { fromLocalInput, toLocalInput } from "./reminder-math";

/** Voice notes are kept short so they cost one transcription credit. */
const MAX_VOICE_SEC = 600;

interface ReviewItem {
  key: string;
  include: boolean;
  title: string;
  notes: string;
  due: string; // datetime-local or date value
  allDay: boolean;
  priority: Priority;
}

type Phase = { k: "input" } | { k: "transcribing" } | { k: "thinking" } | { k: "review"; transcript: string; summary: TasksResponse["summary"]; items: ReviewItem[] };

function aiError(e: unknown, fallback: string) {
  haptic("error");
  if (e instanceof ApiClientError && (e.code === "rate_limited" || e.status === 429)) {
    toast.error(
      <span>
        You&apos;re out of AI credits for now 😅 —{" "}
        <Link href="/pricing" className="font-semibold text-accent underline underline-offset-2">
          see plans
        </Link>
        . Typing to-dos yourself is always free.
      </span>,
    );
    return;
  }
  toast.error(e instanceof ApiClientError ? e.message : fallback);
}

export function VoiceTasks({ lists, onSaved }: { lists: TodoList[]; onSaved: () => void }) {
  const { config } = useConfig();
  const enabled = config.features.summaries && config.tools.notes?.enabled !== false;
  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-[28px] p-6 sm:p-8" style={{ background: "var(--p-notes)" }}>
        <Emoji3D name="mic" size={96} motion="bob" className="absolute -end-2 -top-2 opacity-90 sm:end-4 sm:top-4" />
        <p className="flex items-center gap-2 text-sm font-semibold text-p-ink/80">
          <AiBadge credits={1} /> Voice → to-do
        </p>
        <h2 className="mt-2 max-w-md text-2xl font-extrabold tracking-tight text-p-ink">Just say what&apos;s on your mind.</h2>
        <p className="mt-1 max-w-md text-p-ink/75">“Call mum tomorrow at 6, pay the electricity bill by Friday, buy eggs.” We&apos;ll turn it into a tidy to-do list you can check before saving.</p>
      </div>
      <SignInGate enabled={enabled} what="Voice → to-do">
        <VoiceTasksInner lists={lists} onSaved={onSaved} transcribeOn={config.features.transcription} />
      </SignInGate>
    </div>
  );
}

function VoiceTasksInner({ lists, onSaved, transcribeOn }: { lists: TodoList[]; onSaved: () => void; transcribeOn: boolean }) {
  const { getToken } = useAuth();
  const reduce = useReducedMotion();
  const [mode, setMode] = useState<"voice" | "text">(transcribeOn ? "voice" : "text");
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>({ k: "input" });
  const [listId, setListId] = useState(DEFAULT_LIST_ID);
  const [keepSummary, setKeepSummary] = useState(true);

  const toTasks = useCallback(
    async (input: string) => {
      setPhase({ k: "thinking" });
      try {
        const res = await api<TasksResponse>("/api/v1/ai/tasks", {
          token: getToken,
          body: { text: input.slice(0, MAX_TASK_TEXT), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, now: new Date().toISOString(), locale: navigator.language },
        });
        if (!res.tasks.length) {
          toast("No to-dos found 🤔", { description: "Try mentioning things you need to do, like “email Ali on Monday”." });
          setPhase({ k: "input" });
          return;
        }
        haptic("success");
        setPhase({
          k: "review",
          transcript: input,
          summary: res.summary,
          items: res.tasks.map((t) => ({
            key: newNotesId(),
            include: true,
            title: t.title,
            notes: t.notes ?? "",
            due: t.due ? (t.allDay ? toLocalInput(t.due).slice(0, 10) : toLocalInput(t.due)) : "",
            allDay: Boolean(t.allDay),
            priority: t.priority,
          })),
        });
      } catch (e) {
        aiError(e, "Couldn't make a to-do list. Please try again.");
        setPhase({ k: "input" });
      }
    },
    [getToken],
  );

  const onFinish = useCallback(
    async ({ blob, mime, durationSec }: FinishedRecording) => {
      setPhase({ k: "transcribing" });
      try {
        const form = new FormData();
        const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
        form.append("audio", new File([blob], `voice-note.${ext}`, { type: blob.type || mime }));
        form.append("language", "auto");
        form.append("diarize", "false");
        if (durationSec) form.append("durationSec", String(Math.round(durationSec)));
        const r = await api<{ text?: string }>("/api/v1/ai/transcribe", { form, token: getToken });
        const said = (r.text ?? "").trim();
        if (!said) {
          toast("No speech found 🤫", { description: "Try again a little closer to the mic." });
          setPhase({ k: "input" });
          return;
        }
        setText(said);
        await toTasks(said);
      } catch (e) {
        aiError(e, "Couldn't hear that recording. Please try again.");
        setPhase({ k: "input" });
      }
    },
    [getToken, toTasks],
  );

  const rec = useRecorder((r) => void onFinish(r));
  const recording = rec.phase === "recording" || rec.phase === "paused";
  const { stop } = rec;
  useEffect(() => {
    if (recording && rec.elapsed / 1000 >= MAX_VOICE_SEC) {
      stop();
      toast("That's 10 minutes — wrapping up 🎙️");
    }
  }, [recording, rec.elapsed, stop]);

  const start = async () => {
    try {
      haptic("tick");
      await rec.start();
    } catch (e) {
      haptic("error");
      toast.error((e as Error).message);
    }
  };

  const save = async () => {
    if (phase.k !== "review") return;
    const chosen = phase.items.filter((i) => i.include && i.title.trim());
    if (!chosen.length) return toast("Tick at least one to-do to save.");
    const now = Date.now();
    await putTodos(
      chosen.map((i, n) =>
        makeTodo(newNotesId(), now, {
          title: i.title.trim().slice(0, 300),
          notes: i.notes.trim().slice(0, 5000),
          due: i.due ? fromLocalInput(i.due) : null,
          allDay: Boolean(i.due) && !i.due.includes("T"),
          priority: i.priority,
          listId,
          order: now + n,
        }),
      ),
    );
    if (keepSummary) {
      const body = `${phase.summary.text}\n\n**What you said**\n${phase.transcript}`.slice(0, 50_000);
      await putNote(makeNote(newNotesId(), now, { title: phase.summary.title || "Voice note", body, color: "pistachio", tags: ["voice"] }));
    }
    haptic("success");
    toast.success(`Saved ${chosen.length} to-do${chosen.length === 1 ? "" : "s"} 🎉`, { description: "They're on this device only. Back them up from Settings anytime." });
    setPhase({ k: "input" });
    setText("");
    onSaved();
  };

  if (phase.k === "transcribing" || phase.k === "thinking") {
    return (
      <div className="card grid place-items-center gap-3 px-6 py-12 text-center" aria-live="polite">
        <LensLoader />
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          <Sparkle className="h-4 w-4 animate-twinkle text-accent" />
          {phase.k === "transcribing" ? "Listening back to your note…" : "Turning it into to-dos…"}
        </p>
        <p className="text-sm text-ink-2">Your audio isn&apos;t stored — the result comes straight back to you.</p>
      </div>
    );
  }

  if (phase.k === "review") {
    const items = phase.items;
    const setItems = (next: ReviewItem[]) => setPhase({ ...phase, items: next });
    const upd = (key: string, p: Partial<ReviewItem>) => setItems(items.map((i) => (i.key === key ? { ...i, ...p } : i)));
    const count = items.filter((i) => i.include).length;
    return (
      <div className="space-y-4">
        <div className="card p-5">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-2">
            <Sparkle className="h-4 w-4 text-accent" /> {phase.summary.title || "Your voice note"}
          </p>
          {phase.summary.text && <p className="mt-1.5 text-[15px] text-ink">{phase.summary.text}</p>}
        </div>
        <p className="text-sm text-ink-2">Check each to-do — untick, edit or remove anything before saving.</p>
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {items.map((i) => (
              <motion.li key={i.key} layout={!reduce} exit={{ opacity: 0, x: reduce ? 0 : 30 }} className={cn("rounded-[22px] border border-line bg-surface p-3 transition-opacity", !i.include && "opacity-55")}>
                <div className="flex items-start gap-2.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={i.include}
                    aria-label={i.include ? "Don't save this one" : "Save this one"}
                    onClick={() => {
                      haptic("tick");
                      upd(i.key, { include: !i.include });
                    }}
                    className={cn("mt-2 grid h-6 w-6 shrink-0 place-items-center rounded-md border-2", i.include ? "border-accent bg-accent text-accent-ink" : "border-ink-3")}
                  >
                    {i.include && <Check className="h-4 w-4" strokeWidth={3} />}
                  </button>
                  <div className="min-w-0 flex-1 space-y-2">
                    <input value={i.title} onChange={(e) => upd(i.key, { title: e.target.value })} aria-label="To-do" className="h-10 w-full rounded-xl bg-transparent px-1 text-[15px] font-semibold text-ink outline-none focus:bg-surface-2" maxLength={300} />
                    {i.notes && <input value={i.notes} onChange={(e) => upd(i.key, { notes: e.target.value })} aria-label="Notes" className="h-8 w-full rounded-xl bg-transparent px-1 text-sm text-ink-2 outline-none focus:bg-surface-2" maxLength={1000} />}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type={i.due && !i.due.includes("T") ? "date" : "datetime-local"}
                        value={i.due}
                        onChange={(e) => upd(i.key, { due: e.target.value })}
                        aria-label="Due"
                        className="h-9 rounded-full border border-line bg-surface-2 px-3 text-sm text-ink outline-none focus:border-accent"
                      />
                      <Select value={i.priority} onChange={(e) => upd(i.key, { priority: e.target.value as Priority })} aria-label="Priority" className="h-9 w-32 rounded-full bg-surface-2 text-sm">
                        <option value="none">No priority</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </Select>
                    </div>
                  </div>
                  <button type="button" aria-label="Remove" onClick={() => setItems(items.filter((x) => x.key !== i.key))} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-danger">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={listId} onChange={(e) => setListId(e.target.value)} aria-label="Save to list" className="h-10 w-48">
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.emoji} {l.name}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-2 text-sm text-ink-2">
              <input type="checkbox" checked={keepSummary} onChange={(e) => setKeepSummary(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              Also save the summary as a note
            </label>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setPhase({ k: "input" })}>
              <X className="h-4 w-4" /> Discard
            </Button>
            <Button onClick={() => void save()} disabled={!count} data-testid="voice-save">
              <Check className="h-4 w-4" /> Save {count} to-do{count === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const credits = transcriptionCredits(rec.elapsed / 1000) ?? 1;
  return (
    <div className="space-y-4">
      {transcribeOn && (
        <Segmented
          ariaLabel="How to add"
          value={mode}
          onChange={setMode}
          options={[
            { value: "voice", label: "Speak", icon: <Mic className="h-4 w-4" /> },
            { value: "text", label: "Paste text", icon: <ClipboardPaste className="h-4 w-4" /> },
          ]}
        />
      )}
      {mode === "voice" && transcribeOn ? (
        <div className="card relative overflow-hidden p-6 text-center">
          <div className="mx-auto h-20 max-w-md">
            <Waveform analyser={rec.analyser} running={rec.phase === "recording"} className="h-full w-full" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">{formatTimestamp(rec.elapsed / 1000)}</p>
          <p className="text-xs text-ink-3">Up to 10 minutes</p>
          <div className="mt-5 flex justify-center gap-3">
            {!recording ? (
              <Button size="lg" onClick={() => void start()} disabled={rec.phase === "starting"} data-testid="voice-record">
                <Mic className="h-5 w-5" /> {rec.phase === "starting" ? "Starting…" : "Start talking"}
              </Button>
            ) : (
              <>
                <Button size="lg" variant="secondary" onClick={rec.discard}>
                  <RotateCcw className="h-5 w-5" /> Start over
                </Button>
                <Button size="lg" onClick={rec.stop}>
                  <Square className="h-5 w-5 fill-current" /> Done — make to-dos
                </Button>
              </>
            )}
          </div>
          <p className="mt-4 text-xs text-ink-2">
            Uses {credits + 1} AI credits ({credits} to transcribe, 1 to make the list). Your recording is never stored.
          </p>
        </div>
      ) : (
        <div className="card space-y-3 p-5">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste or type anything — meeting notes, a brain dump, a message from your boss…" aria-label="Text to turn into to-dos" className="min-h-40" maxLength={MAX_TASK_TEXT} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-ink-3">
              {text.length.toLocaleString()} / {MAX_TASK_TEXT.toLocaleString()}
            </span>
            <Button onClick={() => void toTasks(text)} disabled={!text.trim()} data-testid="text-to-tasks">
              Make to-dos <AiBadge onAccent credits={1} />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
