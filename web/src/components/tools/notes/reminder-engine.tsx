"use client";
import { useEffect } from "react";
import { toast } from "sonner";
import { getNotesSettings, loadAll, onNotesChange, putTodo, putTodos, remindersWanted, setRemindersWanted } from "@/lib/client/notes-db";
import { todayStats, type Todo } from "./notes-model";
import { dueReminders, missedDaily, nextDailyOccurrence, nextTodoReminder, timerDelay } from "./reminder-math";
import { scheduleTriggered, showSystemNotification, vibrate } from "./notify";
import { playTone } from "./tones";

const DAILY_LAST = "snapdeft.notes.dailyLastFired";
const LOCK = "snapdeft-notes-reminders";

function alert(title: string, body: string, tag: string, todo?: Todo) {
  const s = getNotesSettings();
  playTone(s.tone, s.volume);
  if (s.vibrate) vibrate([180, 80, 180]);
  if (s.notify && document.visibilityState !== "visible") void showSystemNotification(title, body, tag);
  toast(title, {
    description: body,
    duration: 15_000,
    ...(todo
      ? {
          action: {
            label: "Done",
            onClick: () => void putTodo({ ...todo, done: true, doneAt: Date.now(), remindedAt: todo.remindedAt ?? Date.now(), updatedAt: Date.now() }),
          },
        }
      : { action: { label: "Open", onClick: () => (window.location.href = "/tools/notes?view=today") } }),
  });
}

function dailyBody(todos: Todo[]) {
  const st = todayStats(todos, new Date());
  if (!st.open) return "Nothing due today";
  const first = st.next.map((t) => t.title).join(" · ");
  return `${st.open} to-do${st.open === 1 ? "" : "s"} for today${st.overdue ? ` (${st.overdue} overdue)` : ""}: ${first}`;
}

/** Runs in one tab at a time (Web Locks), re-plans on every change, and catches up on missed reminders. */
function startEngine(): () => void {
  let timer: number | undefined;
  let stopped = false;
  let todos: Todo[] = [];

  const plan = async (first = false) => {
    window.clearTimeout(timer);
    if (stopped) return;
    try {
      todos = (await loadAll()).todos;
    } catch {
      return;
    }
    const now = Date.now();
    setRemindersWanted(todos.some((t) => !t.done && t.remindAt && t.remindedAt === null));
    const settings = getNotesSettings();

    // 1) To-do reminders that are due (or were missed while the site was closed).
    const due = dueReminders(todos, now);
    if (due.length) {
      const stamp = Date.now();
      await putTodos(due.map((t) => ({ ...t, remindedAt: stamp })));
      if (due.length === 1) alert(`${due[0].title}`, first ? "Reminder (while you were away)" : "Reminder", `todo-${due[0].id}`, due[0]);
      else alert(`${due.length} reminders`, due.map((t) => t.title).join(" · "), "todos-batch");
      return; // the write triggers a re-plan
    }

    // 2) The everyday reminder.
    const lastRaw = Number(localStorage.getItem(DAILY_LAST) ?? "");
    const last = Number.isFinite(lastRaw) && lastRaw > 0 ? lastRaw : null;
    const missed = missedDaily(settings.daily, last, new Date(now));
    if (missed) {
      localStorage.setItem(DAILY_LAST, String(now));
      alert("Your day in Snapdeft", dailyBody(todos), "daily");
    } else if (settings.daily.enabled && last === null) {
      // First run after enabling: don't fire for a time that already passed today.
      localStorage.setItem(DAILY_LAST, String(now));
    }

    // 3) Sleep until the next thing.
    const nextTodo = nextTodoReminder(todos, now);
    const nextDaily = settings.daily.enabled ? nextDailyOccurrence(settings.daily, new Date(now)) : null;
    const at = Math.min(nextTodo?.at ?? Infinity, nextDaily?.getTime() ?? Infinity);
    if (nextTodo) void scheduleTriggered(`${nextTodo.todo.title}`, "Reminder from Snapdeft", `todo-${nextTodo.todo.id}`, nextTodo.at);
    if (at !== Infinity) timer = window.setTimeout(() => void plan(), timerDelay(at, now) + 250);
  };

  void plan(true);
  const off = onNotesChange(() => void plan());
  const onVisible = () => document.visibilityState === "visible" && void plan();
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    off();
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/**
 * Site-wide reminder engine. Only opens the notes database when reminders are switched on,
 * and only one open tab runs it (Web Locks where available).
 */
export function ReminderEngine() {
  useEffect(() => {
    let stop: (() => void) | null = null;
    let release: (() => void) | null = null;
    let disposed = false;

    const begin = () => {
      if (stop || disposed || !remindersWanted()) return;
      const locks = (navigator as Navigator & { locks?: LockManager }).locks;
      if (!locks) {
        stop = startEngine();
        return;
      }
      stop = () => undefined; // placeholder while waiting for the lock
      void locks.request(LOCK, () => {
        if (disposed) return;
        stop = startEngine();
        return new Promise<void>((resolve) => (release = resolve));
      });
    };

    begin();
    const off = onNotesChange(begin);
    return () => {
      disposed = true;
      off();
      stop?.();
      release?.();
    };
  }, []);
  return null;
}
