import { cn } from "@/lib/utils/cn";

export function Progress({ value, className, label }: { value: number | null; className?: string; label?: string }) {
  const pct = value === null ? null : Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div
      role="progressbar"
      aria-label={label ?? "Progress"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct ?? undefined}
      className={cn("relative h-2 w-full overflow-hidden rounded-full bg-surface-2", className)}
    >
      {pct === null ? (
        <span className="absolute inset-y-0 w-1/3 animate-[marquee_1.2s_linear_infinite] rounded-full bg-accent/70" />
      ) : (
        <span className="absolute inset-y-0 start-0 rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
      )}
    </div>
  );
}
