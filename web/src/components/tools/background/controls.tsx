"use client";
import type { CSSProperties, ReactNode } from "react";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";

/** Pill toggle used for small choices (engine, size, format, style). */
export function Chip({
  active,
  onClick,
  children,
  testId,
  className,
  label,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
  className?: string;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={() => {
        if (!active) haptic("tick");
        onClick();
      }}
      className={cn(
        "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
        active ? "border-accent bg-accent/10 text-accent" : "border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Square backdrop swatch with a caption. */
export function Swatch({
  active,
  onClick,
  label,
  testId,
  style,
  className,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  testId: string;
  style?: CSSProperties;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`${label} background`}
      data-testid={testId}
      onClick={() => {
        if (!active) haptic("tick");
        onClick();
      }}
      className="group flex w-[68px] shrink-0 flex-col items-center gap-1.5 rounded-[12px] p-1 text-center"
    >
      <span
        style={style}
        className={cn(
          "relative grid h-14 w-14 place-items-center overflow-hidden rounded-[12px] border border-line transition-[box-shadow,transform] group-hover:-translate-y-0.5",
          active && "ring-2 ring-accent ring-offset-2 ring-offset-surface",
          className,
        )}
      >
        {children}
      </span>
      <span className={cn("text-xs leading-tight", active ? "font-semibold text-ink" : "text-ink-2")}>{label}</span>
    </button>
  );
}
