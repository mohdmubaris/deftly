"use client";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { ToolIcon } from "@/components/site/tool-icon";
import { putTodo } from "@/lib/client/notes-db";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { todayStats } from "./notes-model";
import { dueLabel, isLate } from "./todo-format";
import { useNotesData, useNow } from "./use-notes-data";

/**
 * Small "Today" widget: progress and the next few to-dos, tickable in place.
 * Reusable on the home page or anywhere (reads this device's notes database).
 */
export function TodaySummaryCard({ className }: { className?: string }) {
  const { data } = useNotesData();
  const now = useNow();
  const stats = useMemo(() => (data ? todayStats(data.todos, now) : null), [data, now]);
  const pct = stats && stats.total ? Math.round((stats.done / stats.total) * 100) : 0;

  return (
    <div className={cn("card relative overflow-hidden p-5", className)} data-testid="today-card">
      <div className="flex items-center gap-3">
        <ToolIcon id="notes" size="md" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Today</p>
          <p className="text-sm text-ink-2">
            {!stats ? "Loading…" : stats.total === 0 ? "Nothing due today" : stats.open === 0 ? "All done" : `${stats.open} to go${stats.overdue ? ` · ${stats.overdue} overdue` : ""}`}
          </p>
        </div>
        <Link href="/tools/notes?view=today" className="grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink" aria-label="Open Notes & To-do">
          <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
        </Link>
      </div>
      {stats && stats.total > 0 && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Today's progress">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      )}
      {stats && stats.next.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {stats.next.map((t) => (
            <li key={t.id} className="flex items-center gap-2.5">
              <button
                type="button"
                role="checkbox"
                aria-checked={false}
                aria-label={`Complete “${t.title}”`}
                onClick={() => {
                  haptic("success");
                  void putTodo({ ...t, done: true, doneAt: Date.now(), updatedAt: Date.now() });
                }}
                className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-ink-3 text-transparent hover:border-accent hover:text-accent"
              >
                <Check className="h-3 w-3" strokeWidth={3} />
              </button>
              <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{t.title}</span>
              <span className={cn("shrink-0 text-xs", isLate(t, now) ? "font-semibold text-danger" : "text-ink-3")}>{dueLabel(t, now)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
