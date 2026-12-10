import { AudioLines, FilePenLine, ImageUp, NotebookPen, QrCode, ScanText, Scissors, Shrink, type LucideIcon } from "lucide-react";
import { toolById, type ToolId } from "@/lib/tools";
import { cn } from "@/lib/utils/cn";
import { Emoji3D } from "./emoji3d";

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

/** Pastel tile with the tool's 3D emoji (colours from --p-<id>, light + dark). */
export function ToolIcon({ id, size = "md", className }: { id: ToolId; hue?: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = { sm: "h-9 w-9 rounded-xl", md: "h-12 w-12 rounded-2xl", lg: "h-16 w-16 rounded-[22px]" }[size];
  const px = { sm: 24, md: 32, lg: 44 }[size];
  return (
    <span className={cn("grid shrink-0 place-items-center shadow-[inset_0_1px_0_rgb(255_255_255/0.5)]", box, className)} style={{ background: `var(--p-${id})` }} aria-hidden>
      <Emoji3D name={toolById(id).emoji} size={px} />
    </span>
  );
}
