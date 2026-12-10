"use client";
import { CalendarClock, Check, ListChecks, Sparkles, UserRound } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { displayOwner, type SpeakerNames, type SummaryResult } from "./transcript";

export function SummaryView({ summary, names, done, onToggle }: { summary: SummaryResult; names: SpeakerNames; done: boolean[]; onToggle: (index: number) => void }) {
  const finished = done.filter(Boolean).length;
  return (
    <div className="space-y-6" data-testid="rec-summary">
      <div>
        {summary.title && (
          <h3 dir="auto" className="text-xl font-bold tracking-[-0.02em] text-ink">
            {summary.title}
          </h3>
        )}
        {summary.summary && (
          <p dir="auto" className="mt-2 whitespace-pre-wrap leading-relaxed text-ink-2">
            {summary.summary}
          </p>
        )}
      </div>

      {summary.keyPoints.length > 0 && (
        <section aria-labelledby="rec-keypoints">
          <h4 id="rec-keypoints" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-ink-3">
            <Sparkles className="h-4 w-4 text-accent" /> Key points
          </h4>
          <ul className="mt-3 space-y-2">
            {summary.keyPoints.map((k, i) => (
              <li key={i} dir="auto" className="flex gap-3 leading-relaxed text-ink">
                <span aria-hidden className="bg-grad mt-2 h-1.5 w-1.5 shrink-0 rounded-full" />
                <span>{k}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="rec-actions">
        <h4 id="rec-actions" className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.12em] text-ink-3">
          <ListChecks className="h-4 w-4 text-accent" /> Action items
          {summary.actionItems.length > 0 && (
            <span className="ms-auto text-xs font-medium normal-case tracking-normal text-ink-3">
              {finished}/{summary.actionItems.length} done
            </span>
          )}
        </h4>
        {summary.actionItems.length === 0 ? (
          <p className="mt-3 text-sm text-ink-2">No action items were mentioned — enjoy the free time 🎉</p>
        ) : (
          <ul className="mt-3 space-y-2" data-testid="rec-action-items">
            {summary.actionItems.map((a, i) => {
              const owner = displayOwner(a.owner, names);
              const checked = Boolean(done[i]);
              return (
                <li key={i}>
                  <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border border-line p-3 transition-colors hover:bg-surface-2", checked && "bg-surface-2")}>
                    <input type="checkbox" className="peer sr-only" checked={checked} onChange={() => onToggle(i)} data-testid="rec-action-check" />
                    <span
                      aria-hidden
                      className={cn(
                        "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition peer-focus-visible:ring-4 peer-focus-visible:ring-accent/25",
                        checked ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface",
                      )}
                    >
                      {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className={cn("block leading-snug text-ink", checked && "text-ink-3 line-through")}>
                        {a.task}
                      </span>
                      {(owner || a.due) && (
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          {owner && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent">
                              <UserRound className="h-3 w-3" /> <span dir="auto">{owner}</span>
                            </span>
                          )}
                          {a.due && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink-2">
                              <CalendarClock className="h-3 w-3" /> <span dir="auto">{a.due}</span>
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
