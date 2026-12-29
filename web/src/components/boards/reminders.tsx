"use client";
import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { notifyState, requestNotify, showSystemNotification, vibrate } from "@/components/tools/notes/notify";
import { fromLocalInput, timerDelay, toLocalInput } from "@/components/tools/notes/reminder-math";
import { whenLabel } from "@/components/tools/notes/todo-format";
import { playTone } from "@/components/tools/notes/tones";
import { Button } from "@/components/ui/button";
import { LATE_MS, quickTimes, type Reminder } from "@/lib/boards/reminders";
import { useAuth } from "@/lib/client/auth";
import { fetchReminders, onReminders } from "@/lib/client/board-reminders";
import { useBoardOptions } from "@/lib/client/config";
import { getNotesSettings } from "@/lib/client/notes-db";

const SEEN = "snapdeft.reminders.seen";
const seen = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(SEEN) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
};
const mark = (r: Reminder) => `${r.id}@${r.at}`;

/** Rings for tasks and cards on boards, on every page while Snapdeft is open. */
export function BoardReminders() {
  const { user, getToken } = useAuth();
  const { enabled, reminders } = useBoardOptions();
  const uid = user?.uid;
  useEffect(() => {
    if (!uid || !enabled || !reminders) return;
    let list: Reminder[] = [];
    let timer = 0;
    let asked = 0;
    let off = false;
    const plan = () => {
      window.clearTimeout(timer);
      if (off) return;
      const now = Date.now();
      const done = seen();
      const due = list.filter((r) => r.at <= now && r.at > now - LATE_MS && !done[mark(r)]);
      if (due.length) {
        for (const r of due) done[mark(r)] = r.at;
        localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(Object.entries(done).filter(([, t]) => t > now - 2 * LATE_MS))));
        ring(due);
      }
      const next = list.find((r) => r.at > now);
      if (next) timer = window.setTimeout(plan, timerDelay(next.at, now) + 100);
    };
    const load = () => {
      asked = Date.now();
      fetchReminders(getToken).then((l) => ((list = l), plan()), () => undefined);
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - asked > 600_000) load();
      else plan();
    };
    load();
    const stop = onReminders((l) => ((list = l), plan()));
    document.addEventListener("visibilitychange", back);
    return () => {
      off = true;
      window.clearTimeout(timer);
      stop();
      document.removeEventListener("visibilitychange", back);
    };
  }, [uid, enabled, reminders, getToken]);
  return null;
}
function ring(due: Reminder[]) {
  const s = getNotesSettings();
  playTone(s.tone, s.volume);
  if (s.vibrate) vibrate([180, 80, 180]);
  const [title, body] = due.length === 1 ? [due[0].title, `Reminder from “${due[0].name}”`] : [`${due.length} reminders`, due.map((r) => r.title).join(", ").slice(0, 200)];
  const url = due.every((r) => r.board === due[0].board) ? `/boards?b=${due[0].board}` : "/boards";
  if (document.visibilityState !== "visible" || !document.hasFocus()) void showSystemNotification(title, body, `board-${due[0].id}`, url);
  toast(title, { description: body, duration: 60_000, action: { label: "Open board", onClick: () => window.location.assign(url) } });
}

/** Small label with the time of a reminder. */
export const whenShort = (at: number) => whenLabel(new Date(at).toISOString(), false, new Date());

/** Picks when to be reminded. */
export function RemindPanel({ title, at, onSet }: { title: string; at?: number; onSet: (at: number | undefined) => void }) {
  const [perm, setPerm] = useState(() => notifyState());
  const [value, setValue] = useState(() => toLocalInput(at ? new Date(at).toISOString() : null));
  const [now] = useState(() => new Date());
  const picked = Date.parse(fromLocalInput(value) ?? "");
  const late = Number.isFinite(picked) && picked <= now.getTime();
  return (
    <>
      <h2 className="pe-10 text-lg font-semibold text-ink">Remind me</h2>
      <p dir="auto" className="mt-1 truncate text-sm text-ink-2">{title}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {quickTimes(now).map((q) => (
          <button key={q.label} type="button" onClick={() => onSet(q.at)} className="flex min-h-14 flex-col justify-center rounded-[14px] border border-line bg-surface px-3.5 py-2 text-start hover:border-line-strong active:scale-[0.98]">
            <span className="text-sm font-medium text-ink">{q.label}</span>
            <span className="text-xs text-ink-2">{whenShort(q.at)}</span>
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (Number.isFinite(picked) && !late) onSet(picked);
        }}
      >
        <input type="datetime-local" value={value} min={toLocalInput(now.toISOString())} onChange={(e) => setValue(e.target.value)} aria-label="Date and time" className="h-12 min-w-0 flex-1 rounded-[14px] border border-line bg-surface px-3 text-base text-ink outline-none focus:border-accent" />
        <Button type="submit" size="lg" disabled={!Number.isFinite(picked) || late}>Set</Button>
      </form>
      {late && <p role="alert" className="mt-2 text-sm text-ink-2">That time has passed. Pick a later one.</p>}
      {at !== undefined && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => onSet(undefined)}>
          <BellOff className="h-4 w-4" /> Remove the reminder
        </Button>
      )}
      {perm === "default" && (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => void requestNotify().then(setPerm)}>
          <Bell className="h-4 w-4" /> Allow notifications on this device
        </Button>
      )}
      <p className="mt-3 text-[13px] leading-5 text-ink-2">
        Rings here while Snapdeft is open, and in the Snapdeft app on your phone even when it is closed.{perm === "denied" ? " Notifications are blocked in this browser, so you will hear a tone instead." : ""}
      </p>
    </>
  );
}
