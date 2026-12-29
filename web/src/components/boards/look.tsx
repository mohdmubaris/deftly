import type { CSSProperties } from "react";
import { inkOn, look, type Item, type Shape } from "@/lib/boards/model";

export const FONT_CSS = { sans: "inherit", serif: "Georgia, 'Times New Roman', serif", mono: "var(--font-geist-mono), ui-monospace, Consolas, monospace", hand: "'Segoe Print', 'Bradley Hand', 'Noteworthy', 'Comic Sans MS', cursive" } as const;

/** How the text on a card looks. */
export function textStyle(i: Item): CSSProperties {
  const l = look(i);
  const ink = l.ink ?? (l.fill && l.fill !== "none" ? inkOn(l.fill) : undefined);
  return {
    fontSize: l.px,
    lineHeight: l.px > 26 ? 1.25 : 1.45,
    fontFamily: FONT_CSS[l.font],
    fontWeight: l.wt,
    fontStyle: l.it ? "italic" : undefined,
    textDecorationLine: [l.un && "underline", l.st && "line-through"].filter(Boolean).join(" ") || undefined,
    textAlign: l.al,
    // Everything on the card follows, also buttons and small print
    ...(ink ? ({ color: ink, "--ink": ink, "--ink-2": `color-mix(in oklab, ${ink} 75%, transparent)`, "--ink-3": `color-mix(in oklab, ${ink} 55%, transparent)` } as CSSProperties) : {}),
  };
}
/** The card itself: fill, border, corners, shadow, transparency. Shapes draw their own. */
export function boxStyle(i: Item): CSSProperties {
  const l = look(i);
  if (i.kind === "shape") return { opacity: l.op / 100 };
  return {
    ...(l.fill ? { background: l.fill === "none" ? "transparent" : l.fill, borderColor: l.fill === "none" && i.st?.lw === undefined ? "transparent" : undefined } : {}),
    ...(l.lw !== undefined ? { borderWidth: l.lw, borderStyle: "solid" } : {}),
    ...(l.line ? { borderColor: l.line, borderStyle: "solid", ...(l.lw === undefined ? { borderWidth: 2 } : {}) } : {}),
    ...(l.r !== undefined ? { borderRadius: l.r } : {}),
    ...(l.sh ? { boxShadow: "0 10px 28px rgb(0 0 0 / 0.16)" } : {}),
    opacity: l.op / 100,
  };
}

export const SHAPE_PATHS: Record<Exclude<Shape, "square" | "circle" | "divider">, string> = {
  diamond: "M50 1L99 50L50 99L1 50Z",
  triangle: "M50 3L98 97L2 97Z",
  hexagon: "M26 3L74 3L99 50L74 97L26 97L1 50Z",
  star: "M50 3L61.5 37L97.5 37.5L68.5 59L79 94L50 73L21 94L31.5 59L2.5 37.5L38.5 37Z",
  arrow: "M2 34L60 34L60 8L98 50L60 92L60 66L2 66Z",
};
export function ShapeArt({ i }: { i: Item }) {
  const l = look(i);
  const kind = i.shape ?? "square";
  const lw = l.lw ?? (kind === "divider" ? 3 : 1.5);
  const paint = { fill: l.fill === "none" ? "transparent" : (l.fill ?? "var(--bdc)"), stroke: l.line ?? (l.fill && l.fill !== "none" ? l.fill : "var(--h)"), strokeWidth: lw, vectorEffect: "non-scaling-stroke" as const, strokeLinejoin: "round" as const };
  return (
    <svg className={`absolute inset-0 h-full w-full overflow-visible bd-${i.color ?? "blue"}`} viewBox={`0 0 ${i.w} ${i.h}`} aria-hidden style={l.sh ? { filter: "drop-shadow(0 8px 12px rgb(0 0 0 / 0.2))" } : undefined}>
      {kind === "square" && <rect x={lw / 2} y={lw / 2} width={Math.max(1, i.w - lw)} height={Math.max(1, i.h - lw)} rx={l.r ?? 18} {...paint} />}
      {kind === "circle" && <ellipse cx={i.w / 2} cy={i.h / 2} rx={Math.max(1, (i.w - lw) / 2)} ry={Math.max(1, (i.h - lw) / 2)} {...paint} />}
      {kind === "divider" && <line x1={0} x2={i.w} y1={i.h / 2} y2={i.h / 2} {...paint} strokeLinecap="round" />}
      {kind !== "square" && kind !== "circle" && kind !== "divider" && <path d={SHAPE_PATHS[kind]} transform={`scale(${i.w / 100} ${i.h / 100})`} {...paint} />}
    </svg>
  );
}
