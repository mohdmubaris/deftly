"use client";
import { ArrowRight, FileText, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { ApiClientError } from "@/lib/client/api";
import { useState, type DragEvent, type ReactNode } from "react";
import { LensLoader } from "@/components/ui/lens-loader";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils/cn";
import { formatBytes, savedPercent } from "@/lib/utils/format";

let seq = 0;
/** Stable-enough ids for list items (only called from event handlers). */
export const nextId = (prefix = "i") => `${prefix}${++seq}`;

/** A selected file with its size and a "remove" button. */
export function FileSummary({ file, onClear, detail, icon }: { file: File; onClear?: () => void; detail?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-[18px] border border-line bg-surface p-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-accent/10 text-accent">{icon ?? <FileText className="h-5 w-5" />}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink" title={file.name}>
          {file.name}
        </p>
        <p className="text-sm text-ink-2">
          {formatBytes(file.size)}
          {detail ? <> · {detail}</> : null}
        </p>
      </div>
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={`Remove ${file.name}`}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-2 transition hover:bg-surface-2 hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

/** "12.4 MB → 3.1 MB · 75% smaller" */
export function SizeCompare({ before, after, className }: { before: number; after: number; className?: string }) {
  const pct = savedPercent(before, after);
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-ink", className)} data-testid="size-compare">
      <span className="text-ink-2 line-through decoration-ink-3/60">{formatBytes(before)}</span>
      <ArrowRight className="h-4 w-4 text-ink-3 rtl:-scale-x-100" aria-hidden />
      <span className="font-semibold">{formatBytes(after)}</span>
      {pct > 0 && <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs font-semibold text-success">{pct}% smaller</span>}
    </p>
  );
}

/** Loader + label + optional progress bar for long jobs. */
export function Busy({ label, value, onCancel }: { label: string; value?: number | null; onCancel?: () => void }) {
  return (
    <div className="flex items-center gap-4 rounded-[18px] border border-line bg-surface p-4" aria-live="polite">
      <LensLoader size={36} label={label} />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm font-medium text-ink">{label}</p>
        {value !== undefined && <Progress value={value} label={label} />}
      </div>
      {onCancel && (
        <button type="button" onClick={onCancel} className="text-sm font-semibold text-ink-2 hover:text-ink">
          Cancel
        </button>
      )}
    </div>
  );
}

/** Small labelled option row used above main actions. */
export function OptionRow({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Native drag-to-reorder for lists/grids (buttons provide the keyboard and touch path). */
export function useDragReorder(onMove: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const itemProps = (i: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      setDrag(i);
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/x-snapdeft-index", String(i));
    },
    onDragOver: (e: DragEvent) => {
      if (drag === null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (over !== i) setOver(i);
    },
    onDrop: (e: DragEvent) => {
      if (drag === null) return;
      e.preventDefault();
      if (drag !== i) onMove(drag, i);
      setDrag(null);
      setOver(null);
    },
    onDragEnd: () => {
      setDrag(null);
      setOver(null);
    },
  });
  return { itemProps, dragging: drag, over };
}

/** Friendly toast for AI endpoint failures (quota → Plus link). Returns the message shown. */
export function toastAiError(e: unknown, fallback: string): string {
  if (e instanceof ApiClientError && (e.code === "rate_limited" || e.status === 429)) {
    const msg = "You've used today's free AI credits 😅";
    toast.error(msg, {
      description: (
        <span>
          They reset at midnight UTC, or get more with{" "}
          <Link href="/pricing" className="font-semibold underline">
            Plus
          </Link>
          .
        </span>
      ),
    });
    return `${msg} — they reset at midnight UTC, or get more with Plus.`;
  }
  const msg = e instanceof ApiClientError ? e.message : e instanceof Error && e.message && e.message.length < 160 ? e.message : fallback;
  toast.error(msg);
  return msg;
}

/** Small "free, on-device" reassurance line. */
export function FreeNote({ children = "Free · runs on your device" }: { children?: ReactNode }) {
  return <p className="text-xs font-medium text-success">{children}</p>;
}
