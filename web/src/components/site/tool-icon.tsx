import { AudioLines, FilePenLine, ImageUp, NotebookPen, QrCode, ScanText, Scissors, Shrink, type LucideIcon } from "lucide-react";
import type { ToolId } from "@/lib/tools";
import { cn } from "@/lib/utils/cn";

export const TOOL_ICONS: Record<ToolId, LucideIcon> = {
  scanner: ScanText,
  qr: QrCode,
  background: Scissors,
  compressor: Shrink,
  recorder: AudioLines,
  converter: ImageUp,
  "pdf-editor": FilePenLine,
  notes: NotebookPen,
};

/**
 * Flat, solid tool colours (white icon on each keeps ≥ 4.5:1). Each tool is recognisable at a glance,
 * like an app icon, without gradients or 3D.
 */
export const TOOL_COLORS: Record<ToolId, string> = {
  scanner: "#c8283a",
  qr: "#2357d6",
  background: "#7442d8",
  compressor: "#0e7f74",
  recorder: "#c4470f",
  converter: "#0b6f94",
  "pdf-editor": "#b8306f",
  notes: "#8a6200",
};

/** Flat tool icon: solid colour tile, white line icon. */
export function ToolIcon({ id, size = "md", className }: { id: ToolId; hue?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = { sm: "h-8 w-8 rounded-[10px]", md: "h-11 w-11 rounded-[14px]", lg: "h-14 w-14 rounded-[18px]" }[size];
  const icon = { sm: "h-4 w-4", md: "h-[22px] w-[22px]", lg: "h-7 w-7" }[size];
  const Icon = TOOL_ICONS[id] ?? ScanText;
  return (
    <span className={cn("grid shrink-0 place-items-center text-white", box, className)} style={{ background: TOOL_COLORS[id] ?? "var(--accent)" }} aria-hidden>
      <Icon className={icon} strokeWidth={1.75} />
    </span>
  );
}

/** Feature icon used in content lists: accent-tinted tile with the icon in the accent colour. */
export function FeatureIcon({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-accent-tint text-accent", className)} aria-hidden>
      <Icon className="h-5 w-5" strokeWidth={1.75} />
    </span>
  );
}
