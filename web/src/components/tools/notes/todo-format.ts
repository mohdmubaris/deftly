/** Friendly labels for due dates and reminders (pure; locale-aware via Intl). */
import { dueTime, startOfDay, type Todo } from "./notes-model";

const DAY = 86_400_000;

export function dayDiff(a: Date, b: Date): number {
  return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / DAY);
}

/** "Today", "Tomorrow 9:00 AM", "Fri 3:30 PM", "12 Jan", "Yesterday". */
export function whenLabel(iso: string, allDay: boolean, now: Date, locale?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diff = dayDiff(d, now);
  const time = allDay ? "" : ` ${d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`;
  let day: string;
  if (diff === 0) day = "Today";
  else if (diff === 1) day = "Tomorrow";
  else if (diff === -1) day = "Yesterday";
  else if (diff > 1 && diff < 7) day = d.toLocaleDateString(locale, { weekday: "short" });
  else day = d.toLocaleDateString(locale, { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
  return `${day}${time}`;
}

export function dueLabel(t: Todo, now: Date, locale?: string): string | null {
  return t.due ? whenLabel(t.due, t.allDay, now, locale) : null;
}

export function isLate(t: Todo, now: Date): boolean {
  if (t.done) return false;
  const due = dueTime(t);
  return due !== null && due < now.getTime();
}
