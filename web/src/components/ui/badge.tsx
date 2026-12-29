import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

const tones = {
  accent: "bg-accent-tint text-accent",
  spark: "bg-surface-2 text-ink-2",
  neutral: "bg-surface-2 text-ink-2",
  success: "bg-success/12 text-success",
  warning: "bg-warning/15 text-warning",
  danger: "bg-danger/12 text-danger",
};

export function Badge({ tone = "accent", className, children }: { tone?: keyof typeof tones; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-[8px] px-2 py-0.5 text-xs font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

export function ToolBadge({ badge }: { badge: null | "new" | "beta" | "soon" }) {
  if (!badge) return null;
  return <Badge tone={badge === "new" ? "spark" : badge === "beta" ? "accent" : "neutral"}>{badge === "soon" ? "Coming soon" : badge === "new" ? "New" : "Beta"}</Badge>;
}
