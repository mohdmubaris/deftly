import { cn } from "@/lib/utils/cn";

/** The 4-point AI mark (also used inside the logo). Static, single colour. */
export function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("h-4 w-4", className)} aria-hidden fill="currentColor">
      <path d="M12 1.5c.5 4.9 2.9 8.2 9.9 10.5-7 2.3-9.4 5.6-9.9 10.5-.5-4.9-2.9-8.2-9.9-10.5C9.1 9.7 11.5 6.4 12 1.5Z" />
    </svg>
  );
}

/**
 * Marks a feature that uses AI credits. A quiet tag: the AI mark + "AI" (+ cost).
 * Inside a filled accent button pass `onAccent`.
 */
export function AiBadge({ className, credits, label = "AI", onAccent }: { className?: string; credits?: number; label?: string; onAccent?: boolean }) {
  return (
    <span
      data-ai-badge
      title={credits ? `Uses ${credits} AI credit${credits === 1 ? "" : "s"}` : "Uses AI credits"}
      className={cn(
        onAccent ? "bg-white/15 text-white" : "bg-accent-tint text-accent",
        "inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 align-middle text-xs font-medium",
        className,
      )}
    >
      <Sparkle className="h-3 w-3" />
      {label}
      {credits ? <span className="tabular opacity-80">· {credits} cr</span> : null}
    </span>
  );
}
