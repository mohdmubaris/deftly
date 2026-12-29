import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ToolId, ToolMeta } from "@/lib/tools";
import { Sparkle } from "./ai-badge";
import { ToolIcon } from "./tool-icon";

/** The signature: what each tool does to a file, as a mono before → after readout. */
export const TOOL_READOUTS: Partial<Record<ToolId, [string, string]>> = {
  scanner: ["3 photos", "1 PDF · 412 KB"],
  qr: ["camera", "Wi-Fi joined"],
  background: ["photo.jpg", "cutout.png"],
  compressor: ["48.2 MB", "15.6 MB"],
  recorder: ["32 min", "notes + actions"],
  converter: ["IMG_2041.HEIC", "IMG_2041.jpg"],
  "pdf-editor": ["contract.pdf", "signed.pdf"],
  notes: ["voice memo", "5 to-dos"],
};

/** Quiet tool card: icon, name, one line, and the before → after readout. Two per row on phones. */
export function ToolCard({ tool }: { tool: ToolMeta; index?: number }) {
  const readout = TOOL_READOUTS[tool.id];
  return (
    <Link
      href={`/tools/${tool.slug}`}
      data-testid={`tool-card-${tool.id}`}
      className="fi-host group flex flex-col rounded-[24px] border border-line bg-surface p-3.5 transition-[border-color,transform] duration-150 hover:border-accent active:scale-[0.98] sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <ToolIcon id={tool.id} size="lg" />
        {tool.ai.length > 0 && (
          <span className="inline-flex items-center gap-1 text-xs text-ink-3" title="Free on your device, with optional AI extras">
            <Sparkle className="h-3 w-3 text-accent" /> AI<span className="hidden sm:inline"> extras</span>
          </span>
        )}
      </div>
      <h3 className="mt-3 text-[15px] font-medium text-ink sm:mt-4 sm:text-base">{tool.name}</h3>
      <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-ink-2 sm:text-sm">{tool.short}</p>
      <div className="mt-auto hidden sm:flex items-center justify-between gap-2 pt-4">
        {readout ? (
          <span className="readout hidden truncate sm:inline">
            {readout[0]} <span className="text-ink-2">→</span> {readout[1]}
          </span>
        ) : (
          <span />
        )}
        <ArrowRight className="h-4 w-4 shrink-0 text-ink-3 transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-accent rtl:-scale-x-100" strokeWidth={1.5} />
      </div>
    </Link>
  );
}
