import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Quiet empty state: a line icon in a raised tile, a title and one line of help. */
export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-[24px] border border-dashed border-line px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-[14px] bg-surface-2 text-ink-2">
        <Icon className="h-6 w-6" strokeWidth={1.75} />
      </span>
      <p className="mt-3 text-base font-semibold text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-ink-2">{children}</p>}
    </div>
  );
}
