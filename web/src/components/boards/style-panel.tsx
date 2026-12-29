"use client";
import { AlignCenter, AlignLeft, AlignRight, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, Bold, Italic, Minus, Plus, Strikethrough, Underline, X } from "lucide-react";
import type { ReactNode } from "react";
import { COLORS, FONTS, look, SHAPES, type Color, type Item, type Shape, type Style } from "@/lib/boards/model";
import { cn } from "@/lib/utils/cn";
import { FONT_CSS, ShapeArt } from "./look";

const INKS = ["#1c1a17", "#ffffff", "#c22333", "#1f6fc4", "#23804d", "#6a4bc4", "#b25f00", "#6b665e"];
const FILLS = ["#ffffff", "#1c1a17", "#ffd84d", "#ff8a5c", "#f26d85", "#7cc6f2", "#7fd1a0", "#b9a5f0"];
const FONT_NAME = { sans: "Clean", serif: "Classic", mono: "Typewriter", hand: "Handwriting" };

/** Every setting for how the chosen cards look. Beside the board on computers, at the bottom on phones, so changes show as they happen. */
export function StylePanel({ chosen, onStyle, onColor, onShape, onReset, onClose }: { chosen: Item[]; onStyle: (s: Partial<Style>, remove?: (keyof Style)[]) => void; onColor: (c: Color) => void; onShape: (s: Shape) => void; onReset: () => void; onClose: () => void }) {
  const first = chosen[0];
  const l = look(first);
  const text = chosen.some((i) => i.kind !== "image");
  const shape = chosen.every((i) => i.kind === "shape");
  const plainText = chosen.every((i) => i.kind === "text");
  const tall = chosen.some((i) => ["note", "text", "shape"].includes(i.kind));
  return (
    <div role="dialog" aria-label="Style" data-testid="style-panel" data-chrome className="glass absolute inset-x-2 bottom-2 z-[6] max-h-[46dvh] overflow-y-auto overscroll-contain rounded-[24px] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-20 md:end-4 md:top-20 md:max-h-none md:w-[19rem]">
      <div className="sticky -top-4 z-[1] -mx-1 -mt-1 mb-1 flex items-center justify-between rounded-[14px]">
        <p className="ps-1 text-base font-semibold text-ink">Style</p>
        <div className="flex items-center">
          <button type="button" onClick={onReset} className="h-10 rounded-[12px] px-3 text-sm text-ink-2 hover:text-ink">Reset</button>
          <button type="button" aria-label="Close style" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-[12px] bg-surface text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {shape && (
        <Group title="Shape">
          <div className="grid grid-cols-8 gap-1">
            {SHAPES.map((s) => (
              <button key={s} type="button" aria-label={s} aria-pressed={(first.shape ?? "square") === s} onClick={() => onShape(s)} className={cn("relative grid h-9 place-items-center rounded-[10px]", (first.shape ?? "square") === s && "bg-surface ring-2 ring-accent")}>
                <span className="relative h-5 w-5"><ShapeArt i={{ ...first, st: undefined, shape: s, w: 20, h: 20, color: "plain" }} /></span>
              </button>
            ))}
          </div>
        </Group>
      )}

      {text && (
        <>
          <Group title="Text size">
            <Stepper label="Text size" value={l.px} min={8} max={200} step={l.px >= 40 ? 4 : 1} onChange={(px) => onStyle({ px })} />
          </Group>
          <Group title="Font">
            <div className="grid grid-cols-2 gap-1.5">
              {FONTS.map((f) => (
                <Chip key={f} on={l.font === f} onClick={() => onStyle({ font: f })}>
                  <span style={{ fontFamily: FONT_CSS[f] }}>{FONT_NAME[f]}</span>
                </Chip>
              ))}
            </div>
          </Group>
          <Group title="Weight">
            <Range label="Text weight" value={l.wt} min={100} max={900} step={100} onChange={(wt) => onStyle({ wt })} />
          </Group>
          <Group title="Text style">
            <div className="flex flex-wrap gap-1">
              <Tog label="Bold text" on={l.wt >= 600} onClick={() => onStyle({ wt: l.wt >= 600 ? 400 : 700 })} icon={Bold} />
              <Tog label="Italic" on={l.it} onClick={() => onStyle({ it: !l.it })} icon={Italic} />
              <Tog label="Underline" on={l.un} onClick={() => onStyle({ un: !l.un })} icon={Underline} />
              <Tog label="Strikethrough" on={l.st} onClick={() => onStyle({ st: !l.st })} icon={Strikethrough} />
              <span className="mx-1 my-2 w-px bg-line" aria-hidden />
              <Tog label="Align left" on={l.al === "start"} onClick={() => onStyle({ al: "start" })} icon={AlignLeft} />
              <Tog label="Align centre" on={l.al === "center"} onClick={() => onStyle({ al: "center" })} icon={AlignCenter} />
              <Tog label="Align right" on={l.al === "end"} onClick={() => onStyle({ al: "end" })} icon={AlignRight} />
              {tall && (
                <>
                  <Tog label="Top" on={l.va === "top"} onClick={() => onStyle({ va: "top" })} icon={AlignVerticalJustifyStart} />
                  <Tog label="Middle" on={l.va === "middle"} onClick={() => onStyle({ va: "middle" })} icon={AlignVerticalJustifyCenter} />
                  <Tog label="Bottom" on={l.va === "bottom"} onClick={() => onStyle({ va: "bottom" })} icon={AlignVerticalJustifyEnd} />
                </>
              )}
            </div>
          </Group>
          <Group title="Text colour">
            <Swatches label="Text colour" list={INKS} value={l.ink} onPick={(ink) => onStyle({ ink })} onAuto={() => onStyle({}, ["ink"])} />
          </Group>
        </>
      )}
      <Group title={plainText ? "Background" : "Fill"}>
        {!plainText && (
          <div className="mb-1 flex">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Fill ${c}`} aria-pressed={!l.fill && (first.color ?? "plain") === c} onClick={() => onColor(c)} className="grid h-10 w-9 place-items-center">
                <span className={cn(`bd bd-${c} h-6 w-6 rounded-full`, !l.fill && (first.color ?? "plain") === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} />
              </button>
            ))}
          </div>
        )}
        <Swatches label="Fill" list={FILLS} value={l.fill} onPick={(fill) => onStyle({ fill })} onAuto={() => onStyle({}, ["fill"])} none={() => onStyle({ fill: "none" })} />
      </Group>
      <Group title="Border">
        <Swatches label="Border" list={INKS} value={l.line} onPick={(line) => onStyle({ line, ...(l.lw ? {} : { lw: 2 }) })} onAuto={() => onStyle({}, ["line", "lw"])} />
        <Range label="Border width" value={l.lw ?? 1} min={0} max={12} step={1} unit="px" onChange={(lw) => onStyle({ lw })} />
      </Group>
      {(!shape || first.shape === "square") && (
        <Group title="Corners">
          <Range label="Corner roundness" value={l.r ?? 18} min={0} max={80} step={2} unit="px" onChange={(r) => onStyle({ r })} />
        </Group>
      )}
      <Group title="See-through">
        <Range label="Opacity" value={l.op} min={10} max={100} step={5} unit="%" onChange={(op) => onStyle({ op })} />
      </Group>
      <label className="mt-3 flex h-11 items-center justify-between px-1 text-sm text-ink">
        Shadow
        <input type="checkbox" checked={!!l.sh} onChange={(e) => onStyle({ sh: e.target.checked })} className="h-5 w-5 accent-[var(--accent)]" />
      </label>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="mt-3">
      <p className="mb-1.5 ps-1 text-[13px] text-ink-2">{title}</p>
      {children}
    </div>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn("h-11 truncate rounded-[14px] border px-3 text-sm text-ink", on ? "border-accent bg-accent/10" : "border-line bg-surface")}>
      {children}
    </button>
  );
}
function Tog({ label, on, icon: Icon, onClick }: { label: string; on?: boolean; icon: typeof Bold; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={!!on} onClick={onClick} className={cn("grid h-10 w-10 place-items-center rounded-[12px] text-ink", on ? "bg-accent/15 text-accent" : "hover:bg-surface-2")}>
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
    </button>
  );
}
function Range({ label, value, min, max, step, unit = "", onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <div className="flex h-11 items-center gap-3 px-1">
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-[var(--accent)]" />
      <span className="tabular w-11 text-end text-[13px] text-ink-2">{value}{unit}</span>
    </div>
  );
}
function Stepper({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))));
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label="Smaller" onClick={() => set(value - step)} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border border-line bg-surface text-ink"><Minus className="h-4 w-4" /></button>
      <input type="number" inputMode="numeric" aria-label={label} key={value} defaultValue={value} min={min} max={max} onBlur={(e) => Number(e.target.value) && set(Number(e.target.value))} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="tabular h-11 w-16 rounded-[14px] border border-line bg-surface text-center text-base text-ink outline-none focus:border-accent" />
      <button type="button" aria-label="Bigger" onClick={() => set(value + step)} className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border border-line bg-surface text-ink"><Plus className="h-4 w-4" /></button>
      <input type="range" aria-label={`${label} slider`} min={min} max={96} value={Math.min(96, value)} onChange={(e) => set(Number(e.target.value))} className="h-11 min-w-0 flex-1 accent-[var(--accent)]" />
    </div>
  );
}
export function Swatches({ label, list, value, onPick, onAuto, none }: { label: string; list: string[]; value?: string; onPick: (hex: string) => void; onAuto: () => void; none?: () => void }) {
  const custom = value && value !== "none" && !list.includes(value);
  return (
    <div className="flex flex-wrap items-center">
      <button type="button" aria-pressed={!value} onClick={onAuto} className={cn("me-1 h-9 rounded-[12px] px-2.5 text-[13px] text-ink", !value ? "bg-accent/15 text-accent" : "bg-surface")}>Auto</button>
      {none && <button type="button" aria-pressed={value === "none"} onClick={none} className={cn("me-1 h-9 rounded-[12px] px-2.5 text-[13px] text-ink", value === "none" ? "bg-accent/15 text-accent" : "bg-surface")}>None</button>}
      {list.map((c) => (
        <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value === c} onClick={() => onPick(c)} className="grid h-10 w-[30px] place-items-center">
          <span className={cn("h-6 w-6 rounded-full border border-line-strong", value === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} style={{ background: c }} />
        </button>
      ))}
      <label className="relative grid h-10 w-9 cursor-pointer place-items-center" title="Any colour">
        <span className={cn("h-6 w-6 rounded-full border border-line-strong", custom && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} style={{ background: custom ? value : "conic-gradient(#d8404f, #e8b100, #2f9e62, #2f7fd6, #7a5bd0, #d8404f)" }} />
        <input type="color" aria-label={`${label}, any colour`} value={custom ? value : "#d8404f"} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  );
}
