import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cn("card p-5 sm:p-6", className)} {...p} />;
}

export function SectionTitle({ eyebrow, title, subtitle, className, center }: { eyebrow?: string; title: string; subtitle?: string; className?: string; center?: boolean }) {
  return (
    <div className={cn("max-w-2xl", center && "mx-auto text-center", className)}>
      {eyebrow && <p className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-accent">{eyebrow}</p>}
      <h2 className="text-balance text-3xl font-bold tracking-[-0.03em] text-ink sm:text-[42px] sm:leading-[1.08]">{title}</h2>
      {subtitle && <p className="mt-4 text-pretty text-lg leading-relaxed text-ink-2">{subtitle}</p>}
    </div>
  );
}
