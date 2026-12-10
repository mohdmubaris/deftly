import { cn } from "@/lib/utils/cn";

/** Slow, looping dark-red → light-red colour field behind hero sections (pure CSS, respects reduced motion). */
export function Aurora({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 -z-10 overflow-hidden", className)}>
      <div className="absolute -top-40 start-[6%] h-[520px] w-[520px] animate-aurora rounded-full bg-accent/30 blur-[90px] dark:bg-accent/25" />
      <div className="absolute -top-24 end-[4%] h-[460px] w-[460px] animate-aurora rounded-full bg-accent-deep/40 blur-[100px] [animation-delay:-7s] dark:bg-accent-soft/15" />
      <div className="absolute top-48 start-[38%] h-[400px] w-[400px] animate-aurora rounded-full bg-accent-deep/30 blur-[90px] [animation-delay:-13s] dark:bg-accent-deep/45" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,var(--line)_1px,transparent_0)] [background-size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)] opacity-60" />
    </div>
  );
}
