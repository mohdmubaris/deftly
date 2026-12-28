"use client";
import { Check, ListChecks, Mic, MicOff, RotateCcw, Square, Trash2, X } from "lucide-react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AiBadge, Sparkle } from "@/components/site/ai-badge";
import { useRecorder, type FinishedRecording } from "@/components/tools/recorder/use-recorder";
import { formatTimestamp, transcriptionCredits } from "@/components/tools/recorder/recorder-utils";
import { Waveform } from "@/components/tools/recorder/waveform";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { haptic } from "@/lib/client/haptics";
import { newNotesId, putNote, putTodos } from "@/lib/client/notes-db";
import { MAX_TASK_TEXT, type TasksResponse } from "@/lib/notes-tasks";
import { cn } from "@/lib/utils/cn";
import { DEFAULT_LIST_ID, makeNote, makeTodo, splitIntoTasks, type Priority, type TodoList } from "./notes-model";
import { fromLocalInput, toLocalInput } from "./reminder-math";
import { useDictation } from "./use-dictation";

/** Voice notes are kept short so they cost one transcription credit. */
const MAX_VOICE_SEC = 600;

interface ReviewItem {
  key: string;
  include: boolean;
  title: string;
  notes: string;
  due: string; // datetime-local or date value
  priority: Priority;
}

type Review = { transcript: string; summary: TasksResponse["summary"] | null; items: ReviewItem[]; ai: boolean };
type Busy = null | "transcribing" | "thinking";

function aiError(e: unknown, fallback: string) {
  haptic("error");
  if (e instanceof ApiClientError && (e.code === "rate_limited" || e.status === 429)) {
    toast.error(
      <span>
        You&apos;re out of AI credits for now.{" "}
        <Link href="/pricing" className="font-semibold text-accent underline underline-offset-2">
          See plans
        </Link>
        , or use “Make a checklist”, which is free
      </span>,
    );
    return;
  }
  toast.error(e instanceof ApiClientError ? e.message : fallback);
}

/**
 * Voice → to-do. Free path: dictate (browser speech recognition) or type, then “Make a checklist”
 * splits it into items on the device. AI path (credits): record → transcribe → smart to-dos with dates.
 */
export function VoiceTasks({ lists, onSaved }: { lists: TodoList[]; onSaved: () => void }) {
  const { config } = useConfig();
  const { user, getToken } = useAuth();
  const aiOn = config.features.summaries && config.tools.notes?.enabled !== false;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [review, setReview] = useState<Review | null>(null);

  const dict = useDictation((phrase) => setText((t) => (t.trim() ? `${t.trimEnd()}\n${phrase}` : phrase)));

  const freeChecklist = (input: string) => {
    const items = splitIntoTasks(input);
    if (!items.length) return void toast("Nothing to turn into a checklist yet");
    haptic("success");
    setReview({ transcript: input, summary: null, ai: false, items: items.map((title) => ({ key: newNotesId(), include: true, title, notes: "", due: "", priority: "none" })) });
  };

  const aiTasks = useCallback(
    async (input: string) => {
      setBusy("thinking");
      try {
        const res = await api<TasksResponse>("/api/v1/ai/tasks", {
          token: getToken,
          body: { text: input.slice(0, MAX_TASK_TEXT), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, now: new Date().toISOString(), locale: navigator.language },
        });
        if (!res.tasks.length) {
          toast("No to-dos found", { description: "Try mentioning things you need to do, like “email Ali on Monday”" });
          return;
        }
        haptic("success");
        setReview({
          transcript: input,
          summary: res.summary,
          ai: true,
          items: res.tasks.map((t) => ({
            key: newNotesId(),
            include: true,
            title: t.title,
            notes: t.notes ?? "",
            due: t.due ? (t.allDay ? toLocalInput(t.due).slice(0, 10) : toLocalInput(t.due)) : "",
            priority: t.priority,
          })),
        });
      } catch (e) {
        aiError(e, "Couldn't make a to-do list. Please try again");
      } finally {
        setBusy(null);
      }
    },
    [getToken],
  );

  const onTranscribed = useCallback(
    (said: string) => {
      setText(said);
      void aiTasks(said);
    },
    [aiTasks],
  );

  if (busy) {
    return (
      <Card className="grid place-items-center gap-3 py-12 text-center" aria-live="polite">
        <LensLoader />
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          <Sparkle className="h-4 w-4 text-accent" />
          {busy === "transcribing" ? "Transcribing your voice note" : "Turning it into to-dos"}
        </p>
        <p className="text-sm text-ink-2">Your audio and text aren&apos;t stored. The result comes straight back to you</p>
      </Card>
    );
  }

  if (review) {
    return (
      <ReviewScreen
        review={review}
        setReview={setReview}
        lists={lists}
        onDone={() => {
          setReview(null);
          setText("");
          onSaved();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">Say it or type it</h2>
            <p className="text-sm text-ink-2">A brain dump, meeting notes, a message — anything with things to do in it</p>
          </div>
          {dict.supported && (
            <Button
              variant={dict.listening ? "primary" : "secondary"}
              size="sm"
              onClick={() => {
                haptic("tick");
                if (dict.listening) dict.stop();
                else dict.start();
              }}
              aria-pressed={dict.listening}
              data-testid="dictate"
            >
              {dict.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {dict.listening ? "Stop dictation" : "Dictate (free)"}
            </Button>
          )}
        </div>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Call mum tomorrow at 6. Pay the electricity bill by Friday. Buy eggs" aria-label="Text to turn into to-dos" className="min-h-40" maxLength={MAX_TASK_TEXT} />
        {dict.listening && (
          <p className="text-sm italic text-ink-3" aria-live="polite">
            {dict.interim || "Listening…"}
          </p>
        )}
        {dict.error && <p className="text-sm text-danger">{dict.error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-ink-3">
            {text.length.toLocaleString()} / {MAX_TASK_TEXT.toLocaleString()}
          </span>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => freeChecklist(text)} disabled={!text.trim()} data-testid="free-checklist">
              <ListChecks className="h-4 w-4" /> Make a checklist
            </Button>
            {aiOn &&
              (user ? (
                <Button onClick={() => void aiTasks(text)} disabled={!text.trim()} data-testid="text-to-tasks">
                  Smart to-dos <AiBadge onAccent credits={1} />
                </Button>
              ) : (
                <ButtonLink href="/sign-in" variant="ghost">
                  Sign in for smart to-dos <AiBadge credits={1} />
                </ButtonLink>
              ))}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-ink-2">
          “Make a checklist” is free and runs on this device: one to-do per line or sentence. Smart to-dos use AI to pick out the tasks, due dates and priorities.
          {dict.supported ? " Dictation uses your browser's speech recognition, which may process audio on its maker's servers." : ""}
        </p>
      </Card>

      <SignInGate enabled={aiOn && config.features.transcription} what="AI voice notes">
        <RecordCard onTranscribed={onTranscribed} setBusy={setBusy} />
      </SignInGate>
    </div>
  );
}

function RecordCard({ onTranscribed, setBusy }: { onTranscribed: (text: string) => void; setBusy: (b: Busy) => void }) {
  const { getToken } = useAuth();
  const onFinish = useCallback(
    async ({ blob, mime, durationSec }: FinishedRecording) => {
      setBusy("transcribing");
      try {
        const form = new FormData();
        const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
        form.append("audio", new File([blob], `voice-note.${ext}`, { type: blob.type || mime }));
        form.append("language", "auto");
        form.append("diarize", "false");
        if (durationSec) form.append("durationSec", String(Math.round(durationSec)));
        const r = await api<{ text?: string }>("/api/v1/ai/transcribe", { form, token: getToken });
        const said = (r.text ?? "").trim();
        setBusy(null);
        if (!said) {
          toast("No speech found", { description: "Try again a little closer to the mic" });
          return;
        }
        onTranscribed(said);
      } catch (e) {
        setBusy(null);
        aiError(e, "Couldn't transcribe that recording. Please try again");
      }
    },
    [getToken, onTranscribed, setBusy],
  );

  const rec = useRecorder((r) => void onFinish(r));
  const recording = rec.phase === "recording" || rec.phase === "paused";
  const { stop } = rec;
  useEffect(() => {
    if (recording && rec.elapsed / 1000 >= MAX_VOICE_SEC) {
      stop();
      toast("That's 10 minutes, wrapping up");
    }
  }, [recording, rec.elapsed, stop]);

  const credits = transcriptionCredits(Math.max(1, rec.elapsed / 1000)) ?? 1;
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
          Record a voice note <AiBadge />
        </h2>
        <p className="text-sm text-ink-2">We transcribe it and pick out the to-dos, with due dates and priorities</p>
      </div>
      <div className="h-16 rounded-[10px] bg-surface-2 px-3">
        <Waveform analyser={rec.analyser} running={rec.phase === "recording"} className="h-full w-full" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-lg tabular-nums text-ink">
          {formatTimestamp(rec.elapsed / 1000)} <span className="text-sm text-ink-3">/ 10:00</span>
        </p>
        <div className="flex gap-2">
          {!recording ? (
            <Button
              onClick={async () => {
                try {
                  haptic("tick");
                  await rec.start();
                } catch (e) {
                  haptic("error");
                  toast.error((e as Error).message);
                }
              }}
              disabled={rec.phase === "starting"}
              data-testid="voice-record"
            >
              <Mic className="h-4 w-4" /> {rec.phase === "starting" ? "Starting" : "Start recording"}
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={rec.discard}>
                <RotateCcw className="h-4 w-4" /> Start over
              </Button>
              <Button onClick={rec.stop}>
                <Square className="h-4 w-4 fill-current" /> Done
              </Button>
            </>
          )}
        </div>
      </div>
      <p className="text-xs text-ink-2">
        Uses {credits + 1} AI credits ({credits} to transcribe, 1 for the to-dos). Your recording is never stored
      </p>
    </Card>
  );
}

function ReviewScreen({ review, setReview, lists, onDone }: { review: Review; setReview: (r: Review | null) => void; lists: TodoList[]; onDone: () => void }) {
  const reduce = useReducedMotion();
  const [listId, setListId] = useState(DEFAULT_LIST_ID);
  const [keepNote, setKeepNote] = useState(review.ai);
  const items = review.items;
  const setItems = (next: ReviewItem[]) => setReview({ ...review, items: next });
  const upd = (key: string, p: Partial<ReviewItem>) => setItems(items.map((i) => (i.key === key ? { ...i, ...p } : i)));
  const count = items.filter((i) => i.include && i.title.trim()).length;

  const save = async () => {
    const chosen = items.filter((i) => i.include && i.title.trim());
    if (!chosen.length) return;
    const now = Date.now();
    try {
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
      if (keepNote) {
        const body = `${review.summary?.text ? `${review.summary.text}\n\n` : ""}**What you said**\n${review.transcript}`.slice(0, 50_000);
        await putNote(makeNote(newNotesId(), now, { title: review.summary?.title || "Voice note", body, color: "plain", tags: ["voice"] }));
      }
      haptic("success");
      toast.success(`Saved ${chosen.length} to-do${chosen.length === 1 ? "" : "s"}`, { description: "Kept on this device only. Back them up from Settings" });
      onDone();
    } catch {
      toast.error("Couldn't save these to-dos. Please try again");
    }
  };

  return (
    <div className="space-y-4">
      {review.summary?.text ? (
        <Card>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-2">
            <Sparkle className="h-4 w-4 text-accent" /> {review.summary.title || "Your voice note"}
          </p>
          <p className="mt-1.5 text-[15px] text-ink">{review.summary.text}</p>
        </Card>
      ) : null}
      <p className="text-sm text-ink-2">Check each to-do. Untick, edit or remove anything before saving</p>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {items.map((i) => (
            <motion.li key={i.key} layout={!reduce} exit={{ opacity: 0, x: reduce ? 0 : 24 }} className={cn("rounded-[16px] border border-line bg-surface p-3 transition-opacity", !i.include && "opacity-60")}>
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
                  className={cn("mt-2.5 grid h-5 w-5 shrink-0 place-items-center rounded-[6px] border", i.include ? "border-accent bg-accent text-accent-ink" : "border-ink-3")}
                >
                  {i.include && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                </button>
                <div className="min-w-0 flex-1 space-y-2">
                  <input value={i.title} onChange={(e) => upd(i.key, { title: e.target.value })} aria-label="To-do" className="h-10 w-full rounded-[10px] bg-transparent px-1 text-[15px] font-medium text-ink outline-none focus:bg-surface-2" maxLength={300} />
                  {i.notes && <input value={i.notes} onChange={(e) => upd(i.key, { notes: e.target.value })} aria-label="Notes" className="h-8 w-full rounded-[10px] bg-transparent px-1 text-sm text-ink-2 outline-none focus:bg-surface-2" maxLength={1000} />}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type={i.due && !i.due.includes("T") ? "date" : "datetime-local"}
                      value={i.due}
                      onChange={(e) => upd(i.key, { due: e.target.value })}
                      aria-label="Due"
                      className="h-9 rounded-[10px] border border-line bg-surface-2 px-3 text-sm text-ink outline-none focus:border-accent"
                    />
                    <Select value={i.priority} onChange={(e) => upd(i.key, { priority: e.target.value as Priority })} aria-label="Priority" className="h-9 w-36 text-sm">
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
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={listId} onChange={(e) => setListId(e.target.value)} aria-label="Save to list" className="h-10 w-48">
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="checkbox" checked={keepNote} onChange={(e) => setKeepNote(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Also keep the text as a note
          </label>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setReview(null)}>
            <X className="h-4 w-4" /> Discard
          </Button>
          <Button onClick={() => void save()} disabled={!count} data-testid="voice-save">
            <Check className="h-4 w-4" /> Save {count} to-do{count === 1 ? "" : "s"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
