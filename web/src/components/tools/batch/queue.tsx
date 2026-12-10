"use client";
import { ArrowRight, CircleAlert, CircleCheck, LoaderCircle, X } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { formatBytes, savedPercent } from "@/lib/utils/format";

export type QueueStatus = "queued" | "working" | "done" | "error" | "skipped" | "canceled";

const STATUS: Record<QueueStatus, { label: string; cls: string }> = {
  queued: { label: "Waiting", cls: "bg-surface-2 text-ink-2" },
  working: { label: "Working", cls: "bg-accent/12 text-accent" },
  done: { label: "Done", cls: "bg-success/15 text-success" },
  error: { label: "Failed", cls: "bg-danger/12 text-danger" },
  skipped: { label: "Skipped", cls: "bg-warning/15 text-warning" },
  canceled: { label: "Cancelled", cls: "bg-surface-2 text-ink-3" },
};

/** One file in a batch: thumbnail, name, size before → after, progress, and actions. */
export function QueueRow({
  thumb,
  icon,
  name,
  status,
  progress,
  before,
  after,
  meta,
  note,
  noteTone = "info",
  actions,
  onRemove,
  removeDisabled,
  testId,
  overlay,
}: {
  thumb?: string;
  icon?: ReactNode;
  name: string;
  status: QueueStatus;
  /** 0..1, or null for "busy" without a number. */
  progress?: number | null;
  before: number;
  after?: number;
  meta?: ReactNode;
  note?: ReactNode;
  noteTone?: "info" | "warn" | "error";
  actions?: ReactNode;
  onRemove?: () => void;
  removeDisabled?: boolean;
  testId?: string;
  overlay?: ReactNode;
}) {
  const s = STATUS[status];
  const pct = after !== undefined ? savedPercent(before, after) : 0;
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      data-testid={testId}
      data-status={status}
      className="relative flex gap-3 rounded-3xl border border-line bg-surface p-3 shadow-[0_8px_24px_-18px_var(--shadow-tint)]"
    >
      <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-surface-2">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
          <img src={thumb} alt="" className={cn("h-full w-full object-cover", status === "working" && "animate-pulse")} />
        ) : (
          <span className="text-ink-3">{icon}</span>
        )}
        {overlay}
        {status === "working" && (
          <span className="absolute inset-0 grid place-items-center bg-black/25">
            <LoaderCircle className="h-6 w-6 animate-spin text-white" />
          </span>
        )}
        {status === "done" && (
          <span className="absolute bottom-1 end-1 grid h-6 w-6 place-items-center rounded-full bg-success text-white shadow">
            <CircleCheck className="h-4 w-4" />
          </span>
        )}
        {status === "error" && (
          <span className="absolute bottom-1 end-1 grid h-6 w-6 place-items-center rounded-full bg-danger text-white shadow">
            <CircleAlert className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink" title={name}>
            {name}
          </p>
          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", s.cls)}>
            {status === "working" && typeof progress === "number" ? `${Math.round(progress * 100)}%` : s.label}
          </span>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-ink-2">
          <span>{formatBytes(before)}</span>
          {after !== undefined && (
            <>
              <ArrowRight className="h-3 w-3 rtl:-scale-x-100" />
              <span className="font-semibold text-ink">{formatBytes(after)}</span>
              {pct > 0 && <span className="rounded-full bg-success/15 px-1.5 font-semibold text-success">−{pct}%</span>}
            </>
          )}
          {meta && <span className="text-ink-3">· {meta}</span>}
        </p>
        {status === "working" && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={`Processing ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={typeof progress === "number" ? Math.round(progress * 100) : undefined}>
            <div
              className={cn("h-full rounded-full bg-grad transition-[width] duration-300", typeof progress !== "number" && "w-1/3 animate-pulse")}
              style={typeof progress === "number" ? { width: `${Math.max(4, progress * 100)}%` } : undefined}
            />
          </div>
        )}
        {note && <p className={cn("mt-1 text-xs", noteTone === "error" ? "text-danger" : noteTone === "warn" ? "text-warning" : "text-ink-3")}>{note}</p>}
        {actions && <div className="mt-2 flex flex-wrap items-center gap-1.5">{actions}</div>}
      </div>
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
          disabled={removeDisabled}
          className="absolute -end-2 -top-2 grid h-7 w-7 place-items-center rounded-full border border-line bg-surface text-ink-2 shadow-sm transition hover:text-danger disabled:opacity-0"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </motion.li>
  );
}

/** "12 / 30 files" counter with a gentle bar. */
export function BatchCounter({ count, max }: { count: number; max: number }) {
  return (
    <div className="flex items-center gap-2 text-xs font-medium text-ink-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
        <div className={cn("h-full rounded-full", count >= max ? "bg-warning" : "bg-grad")} style={{ width: `${Math.min(100, (count / max) * 100)}%` }} />
      </div>
      {count} / {max} files
    </div>
  );
}
