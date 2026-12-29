"use client";
import { motion } from "motion/react";
import { useId, type ReactNode } from "react";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

/** Pill tab bar with a sliding indicator. Scrolls horizontally on small screens. */
export function Segmented<T extends string>({ options, value, onChange, className, ariaLabel }: { options: SegmentOption<T>[]; value: T; onChange: (v: T) => void; className?: string; ariaLabel: string }) {
  const id = useId();
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn("no-scrollbar flex gap-0.5 overflow-x-auto rounded-[14px] border border-line bg-surface-2 p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => {
              if (!active) haptic("tick");
              onChange(o.value);
            }}
            className={cn("relative flex h-8 shrink-0 items-center gap-1.5 rounded-[12px] px-3 text-sm transition-colors", active ? "text-ink" : "text-ink-2 hover:text-ink")}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-[12px] bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.08)]" transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }} />}
            <span className="relative flex items-center gap-1.5">
              {o.icon}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
