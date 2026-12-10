/**
 * Reminder scheduling math (pure, local-time based so DST is handled by the platform's calendar).
 * Unit tested across DST changes.
 */
import type { Todo } from "./notes-model";

export interface DailyRule {
  enabled: boolean;
  /** "HH:MM", 24-hour, local time. */
  time: string;
  /** Days of the week (0 = Sunday … 6 = Saturday). Empty = every day. */
  days: number[];
}

export function parseHm(time: string): { h: number; m: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? { h, m: min } : null;
}

/**
 * The wall-clock time on a calendar day. If that time doesn't exist (spring-forward gap)
 * the platform moves it forward, e.g. 02:30 → 03:30, which is what people expect from an alarm.
 */
const at = (y: number, mo: number, d: number, h: number, m: number) => new Date(y, mo, d, h, m, 0, 0);

/** Next time the daily rule fires strictly after `after`, or null if the rule can never fire. */
export function nextDailyOccurrence(rule: Pick<DailyRule, "time" | "days">, after: Date): Date | null {
  const hm = parseHm(rule.time);
  if (!hm) return null;
  const days = rule.days.length ? rule.days : [0, 1, 2, 3, 4, 5, 6];
  for (let i = 0; i <= 7; i++) {
    const c = at(after.getFullYear(), after.getMonth(), after.getDate() + i, hm.h, hm.m);
    // Calendar day for the weekday check (a gap-shifted time stays on the same date).
    if (days.includes(c.getDay()) && c.getTime() > after.getTime()) return c;
  }
  return null;
}

/** Most recent time the rule fired at or before `atOrBefore`, or null. */
export function prevDailyOccurrence(rule: Pick<DailyRule, "time" | "days">, atOrBefore: Date): Date | null {
  const hm = parseHm(rule.time);
  if (!hm) return null;
  const days = rule.days.length ? rule.days : [0, 1, 2, 3, 4, 5, 6];
  for (let i = 0; i <= 7; i++) {
    const c = at(atOrBefore.getFullYear(), atOrBefore.getMonth(), atOrBefore.getDate() - i, hm.h, hm.m);
    if (days.includes(c.getDay()) && c.getTime() <= atOrBefore.getTime()) return c;
  }
  return null;
}

/** How long ago a missed reminder may be and still be shown when the site opens again. */
export const MISSED_WINDOW_MS = 12 * 3_600_000;

/** Daily reminder that fired while the site was closed (within the missed window), if any. */
export function missedDaily(rule: DailyRule, lastFiredAt: number | null, now: Date): Date | null {
  if (!rule.enabled) return null;
  const prev = prevDailyOccurrence(rule, now);
  if (!prev) return null;
  if (lastFiredAt !== null && lastFiredAt >= prev.getTime()) return null;
  return now.getTime() - prev.getTime() <= MISSED_WINDOW_MS ? prev : null;
}

/** Open to-dos whose reminder time has passed and that haven't been shown yet. */
export function dueReminders(todos: Todo[], now: number): Todo[] {
  return todos.filter((t) => !t.done && t.remindAt && t.remindedAt === null && Date.parse(t.remindAt) <= now);
}

/** Next upcoming to-do reminder after `now`. */
export function nextTodoReminder(todos: Todo[], now: number): { todo: Todo; at: number } | null {
  let best: { todo: Todo; at: number } | null = null;
  for (const t of todos) {
    if (t.done || !t.remindAt || t.remindedAt !== null) continue;
    const at = Date.parse(t.remindAt);
    if (Number.isNaN(at) || at <= now) continue;
    if (!best || at < best.at) best = { todo: t, at };
  }
  return best;
}

/** setTimeout can't wait longer than ~24.8 days; we also re-plan at least hourly to survive sleep/clock changes. */
export const MAX_TIMER_MS = 3_600_000;
export const timerDelay = (at: number, now: number) => Math.max(0, Math.min(at - now, MAX_TIMER_MS));

/** "HH:MM" → "8:00 AM" style label in the person's locale. */
export function formatHm(time: string, locale?: string): string {
  const hm = parseHm(time);
  if (!hm) return time;
  return new Date(2000, 0, 1, hm.h, hm.m).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
}

/** Convert an ISO instant to the value of an <input type="datetime-local"> in local time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Parse an <input type="datetime-local"> / "date" value (local time) to ISO, or null. */
export function fromLocalInput(v: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(v);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
