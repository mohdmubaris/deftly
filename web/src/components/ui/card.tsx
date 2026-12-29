import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cn("card p-5 sm:p-6", className)} {...p} />;
}

/** Section heading. The eyebrow is a quiet sentence-case label, not an uppercase tracked one. */
export function SectionTitle({ eyebrow, title, subtitle, className, center }: { eyebrow?: string; title: string; subtitle?: string; className?: string; center?: boolean }) {
  return (
    <div className={cn("max-w-2xl", center && "mx-auto text-center", className)}>
      {eyebrow && (
        <p className={cn("mb-3 flex items-center gap-2.5 text-sm font-medium text-accent", center && "justify-center")}>
          <span className="anim-rule h-0.5 w-6 rounded-full bg-accent" aria-hidden />
          {eyebrow}
        </p>
      )}
      <h2 className="text-balance text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[40px] sm:leading-[1.1]">{title}</h2>
      {subtitle && <p className="mt-4 max-w-xl text-pretty text-[17px] leading-7 text-ink-2">{subtitle}</p>}
    </div>
  );
}
