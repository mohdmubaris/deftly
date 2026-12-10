"use client";
import { cn } from "@/lib/utils/cn";
import { haptic } from "@/lib/client/haptics";

export function Switch({ checked, onChange, label, description, disabled, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean; id?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start justify-between gap-4", disabled && "cursor-not-allowed opacity-60")} htmlFor={id}>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-ink-2">{description}</span>}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => {
          haptic("tick");
          onChange(!checked);
        }}
        className={cn("relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors duration-200", checked ? "bg-accent" : "bg-line")}
      >
        <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow-md transition-[inset-inline-start] duration-200", checked ? "start-[22px]" : "start-0.5")} />
      </button>
    </label>
  );
}
