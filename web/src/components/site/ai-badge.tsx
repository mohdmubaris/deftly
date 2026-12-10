import { cn } from "@/lib/utils/cn";

/** The 4-point AI sparkle (also used inside the logo). */
export function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("h-4 w-4", className)} aria-hidden fill="currentColor">
      <path d="M12 1.5c.5 4.9 2.9 8.2 9.9 10.5-7 2.3-9.4 5.6-9.9 10.5-.5-4.9-2.9-8.2-9.9-10.5C9.1 9.7 11.5 6.4 12 1.5Z" />
    </svg>
  );
}

/**
 * Marks a feature that uses AI (and AI credits). Put it next to the label of every AI action.
 * Inside a primary (gradient) button pass `onAccent`.
 * `credits` shows the cost, e.g. <AiBadge credits={1} />.
 */
export function AiBadge({ className, credits, label = "AI", onAccent }: { className?: string; credits?: number; label?: string; /** Inside a red/gradient button */ onAccent?: boolean }) {
  return (
    <span
      data-ai-badge
      title={credits ? `Uses ${credits} AI credit${credits === 1 ? "" : "s"}` : "Uses AI credits"}
      className={cn(onAccent ? "bg-white/20 ring-1 ring-white/40" : "bg-grad", "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white align-middle", className)}
    >
      <Sparkle className="h-3 w-3 animate-twinkle" />
      {label}
      {credits ? <span className="font-semibold normal-case opacity-85">· {credits} cr</span> : null}
    </span>
  );
}
