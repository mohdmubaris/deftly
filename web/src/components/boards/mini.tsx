import { bounds, itemsIn, type Board, type Color } from "@/lib/boards/model";
import { cn } from "@/lib/utils/cn";

export const byColor = (c: Color) => cn("bd-dot h-2.5 w-2.5 shrink-0 rounded-full", `bd-${c}`, c === "plain" && "!bg-ink-3");

/** A small drawing of a board, or of what's in a folder. */
export function Mini({ b, folder, className }: { b: Pick<Board, "items">; folder?: string; className?: string }) {
  const items = itemsIn(b.items, folder);
  const box = bounds(items);
  return (
    <span className={cn("bd-canvas !touch-auto block h-28 overflow-hidden", className)} style={{ backgroundSize: "14px 14px" }} aria-hidden>
      {box && (
        <svg viewBox={`${box.x - 24} ${box.y - 24} ${box.w + 48} ${box.h + 48}`} className="h-full w-full p-2" preserveAspectRatio="xMidYMid meet">
          {[...items]
            .sort((x, y) => Number(y.kind === "group") - Number(x.kind === "group"))
            .slice(0, 200)
            .map((i) => (
              <rect key={i.id} x={i.x} y={i.y} width={i.w} height={i.h} rx={i.kind === "group" ? 26 : 18} className={cn(`bd-${i.color ?? "plain"}`)} style={{ fill: i.st?.fill && i.st.fill !== "none" ? i.st.fill : i.kind === "image" ? "color-mix(in oklab, var(--accent) 45%, var(--surface))" : i.kind === "text" ? "var(--ink-3)" : i.kind === "group" ? "color-mix(in oklab, var(--bdc, var(--surface)) 55%, var(--paper))" : "var(--bdc, var(--surface))", stroke: "var(--line-strong)", strokeWidth: 3 }} />
            ))}
        </svg>
      )}
    </span>
  );
}
