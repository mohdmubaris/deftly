"use client";
import { Crop, FlipHorizontal2, FlipVertical2, MapPinOff, RotateCcw, RotateCw, Scaling, Stamp, Tag } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { TRACE_PRESETS, type TracePreset } from "./codec-core";
import { CROP_RATIOS, SIZE_PRESETS, type CropSpec, type EditOptions, type PageSize, type ResizeSpec, type Rotation, type WatermarkPos } from "./edit";
import { OUT_FORMATS, OUT_ORDER, type OutFormat } from "./formats";

export interface ConvertSettings {
  format: OutFormat;
  edit: EditOptions;
  icoSizes: number[];
  trace: TracePreset;
  pdfMode: "combine" | "separate";
  pdfSize: PageSize;
  pdfMargin: number;
  /** Resolution for rendering PDF pages that are being converted to images. */
  pdfDpi: number;
}

export const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

const label = "block text-sm font-medium text-ink";

function Field({ title, htmlFor, children, className }: { title: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className={label}>
          {title}
        </label>
      ) : (
        <p className={label}>{title}</p>
      )}
      {children}
    </div>
  );
}

function Chip({ active, onClick, children, testId }: { active: boolean; onClick: () => void; children: ReactNode; testId?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      data-testid={testId}
      onClick={() => {
        haptic("tick");
        onClick();
      }}
      className={cn(
        "h-9 rounded-full border px-3.5 text-sm font-semibold transition",
        active ? "border-transparent bg-accent text-accent-ink shadow-[0_6px_18px_-10px_var(--accent)]" : "border-line bg-surface text-ink-2 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Output format tiles + the options that belong to the chosen format. */
export function FormatPicker({ s, set, hasPdfInput }: { s: ConvertSettings; set: (p: Partial<ConvertSettings>) => void; hasPdfInput: boolean }) {
  const info = OUT_FORMATS[s.format];
  const e = s.edit;
  const setEdit = (p: Partial<EditOptions>) => set({ edit: { ...e, ...p } });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Convert to" data-testid="converter-format">
        {OUT_ORDER.map((f) => {
          const active = f === s.format;
          return (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={active}
              data-value={f}
              onClick={() => {
                haptic("tick");
                set({ format: f });
              }}
              className={cn(
                "rounded-2xl border p-3 text-start transition",
                active ? "border-transparent bg-[var(--p-converter)] ring-2 ring-accent" : "border-line bg-surface hover:border-accent/50",
              )}
            >
              <span className={cn("block text-base font-extrabold tracking-tight", active ? "text-grad" : "text-ink")}>{OUT_FORMATS[f].label}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-ink-2">{OUT_FORMATS[f].hint}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {info.lossy && (
          <Field title={`Quality · ${e.quality}%`} htmlFor="cv-q" className="col-span-2">
            <input
              id="cv-q"
              type="range"
              min={30}
              max={100}
              step={1}
              value={e.quality}
              onChange={(ev) => setEdit({ quality: Number(ev.target.value) })}
              className="w-full accent-[var(--accent)]"
              data-testid="converter-quality"
            />
            <p className="flex justify-between text-[11px] text-ink-3">
              <span>Smaller file</span>
              <span>Best quality</span>
            </p>
          </Field>
        )}
        {(!info.alpha || e.resize.mode === "preset") && (
          <Field title={info.alpha ? "Padding colour" : "Background (for transparent areas)"} htmlFor="cv-bg">
            <div className="flex items-center gap-2">
              <input
                id="cv-bg"
                type="color"
                value={e.background}
                onChange={(ev) => setEdit({ background: ev.target.value })}
                className="h-11 w-14 cursor-pointer rounded-xl border border-line bg-surface p-1"
                data-testid="converter-bg"
              />
              <span className="font-mono text-xs text-ink-2">{e.background}</span>
            </div>
          </Field>
        )}
        {s.format === "ico" && (
          <Field title="Icon sizes (px)" className="col-span-2">
            <div className="flex flex-wrap gap-1.5">
              {ICO_SIZES.map((n) => (
                <Chip
                  key={n}
                  active={s.icoSizes.includes(n)}
                  onClick={() => {
                    const next = s.icoSizes.includes(n) ? s.icoSizes.filter((x) => x !== n) : [...s.icoSizes, n];
                    set({ icoSizes: next.length ? next : [n] });
                  }}
                >
                  {n}
                </Chip>
              ))}
            </div>
            <p className="text-xs text-ink-3">Non-square images are centred on a transparent square.</p>
          </Field>
        )}
        {s.format === "svg" && (
          <Field title="Trace style" className="col-span-2">
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(TRACE_PRESETS) as TracePreset[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={s.trace === t}
                  onClick={() => set({ trace: t })}
                  className={cn("rounded-2xl border p-2.5 text-start transition", s.trace === t ? "border-transparent bg-[var(--p-converter)] ring-2 ring-accent" : "border-line bg-surface")}
                >
                  <span className="block text-sm font-bold text-ink">{TRACE_PRESETS[t].label}</span>
                  <span className="block text-[11px] text-ink-2">{TRACE_PRESETS[t].hint}</span>
                </button>
              ))}
            </div>
          </Field>
        )}
        {s.format === "pdf" && (
          <>
            <Field title="Make" className="col-span-2">
              <Segmented
                ariaLabel="PDF output"
                value={s.pdfMode}
                onChange={(v) => set({ pdfMode: v })}
                options={[
                  { value: "combine", label: "One PDF, all images" },
                  { value: "separate", label: "One PDF per image" },
                ]}
              />
            </Field>
            <Field title="Page size" htmlFor="cv-pdf-size">
              <Select id="cv-pdf-size" value={s.pdfSize} onChange={(ev) => set({ pdfSize: ev.target.value as PageSize })}>
                <option value="a4">A4</option>
                <option value="letter">US Letter</option>
                <option value="fit">Fit to image</option>
              </Select>
            </Field>
            <Field title="Margin" htmlFor="cv-pdf-margin">
              <Select id="cv-pdf-margin" value={String(s.pdfMargin)} onChange={(ev) => set({ pdfMargin: Number(ev.target.value) })}>
                <option value="0">None</option>
                <option value="5">Small · 5 mm</option>
                <option value="10">Medium · 10 mm</option>
                <option value="20">Large · 20 mm</option>
              </Select>
            </Field>
          </>
        )}
        {hasPdfInput && (
          <Field title="PDF pages render at" htmlFor="cv-pdf-dpi">
            <Select id="cv-pdf-dpi" value={String(s.pdfDpi)} onChange={(ev) => set({ pdfDpi: Number(ev.target.value) })}>
              <option value="96">Screen · 96 dpi</option>
              <option value="150">Sharp · 150 dpi</option>
              <option value="300">Print · 300 dpi</option>
            </Select>
          </Field>
        )}
      </div>
    </div>
  );
}

type Tab = "resize" | "crop" | "rotate" | "mark" | "name";

/** Edit options that apply to every file in the batch. */
export function EditTabs({ s, set, onCropTab }: { s: ConvertSettings; set: (p: Partial<ConvertSettings>) => void; onCropTab?: (open: boolean) => void }) {
  const [tab, setTab] = useState<Tab>("resize");
  const e = s.edit;
  const setEdit = (p: Partial<EditOptions>) => set({ edit: { ...e, ...p } });
  const setResize = (r: ResizeSpec) => setEdit({ resize: r });
  const cropId = e.crop.mode === "none" ? "none" : e.crop.mode === "free" ? "free" : (CROP_RATIOS.find((c) => c.ratio && e.crop.mode === "ratio" && Math.abs(c.ratio - e.crop.ratio) < 1e-6)?.id ?? "custom");
  const [customW, setCustomW] = useState("3");
  const [customH, setCustomH] = useState("2");

  const pickCrop = (id: string) => {
    let crop: CropSpec;
    if (id === "none") crop = { mode: "none" };
    else if (id === "free") crop = { mode: "free", x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
    else if (id === "custom") crop = { mode: "ratio", ratio: (Number(customW) || 1) / (Number(customH) || 1), cx: 0.5, cy: 0.5, k: 1 };
    else crop = { mode: "ratio", ratio: CROP_RATIOS.find((c) => c.id === id)!.ratio!, cx: 0.5, cy: 0.5, k: 1 };
    setEdit({ crop });
    onCropTab?.(crop.mode !== "none");
  };

  const rotate = (d: 90 | -90) => setEdit({ rotate: (((e.rotate + d) % 360) + 360) % 360 as Rotation });
  const wm = e.watermark;
  const setWm = (p: Partial<NonNullable<EditOptions["watermark"]>>) => setEdit({ watermark: { text: "© Deftly", pos: "br", opacity: 0.6, size: 5, color: "light", ...wm, ...p } });

  const tabs: { value: Tab; label: string; icon: ReactNode }[] = [
    { value: "resize", label: "Resize", icon: <Scaling className="h-4 w-4" /> },
    { value: "crop", label: "Crop", icon: <Crop className="h-4 w-4" /> },
    { value: "rotate", label: "Rotate", icon: <RotateCw className="h-4 w-4" /> },
    { value: "mark", label: "Watermark", icon: <Stamp className="h-4 w-4" /> },
    { value: "name", label: "Name & info", icon: <Tag className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-4">
      <Segmented
        ariaLabel="Edit options"
        value={tab}
        onChange={(t) => {
          setTab(t);
          onCropTab?.(t === "crop" && e.crop.mode !== "none");
        }}
        options={tabs}
      />

      {tab === "resize" && (
        <div className="grid grid-cols-2 gap-4" data-testid="converter-resize">
          <Field title="Resize" htmlFor="cv-resize" className="col-span-2 sm:col-span-1">
            <Select
              id="cv-resize"
              value={e.resize.mode === "preset" ? `preset:${e.resize.id}` : e.resize.mode}
              data-testid="converter-preset"
              onChange={(ev) => {
                const v = ev.target.value;
                if (v.startsWith("preset:")) setResize({ mode: "preset", id: v.slice(7), fit: "cover" });
                else if (v === "px") setResize({ mode: "px", width: 1920, height: null });
                else if (v === "percent") setResize({ mode: "percent", percent: 50 });
                else if (v === "longest") setResize({ mode: "longest", px: 2048 });
                else setResize({ mode: "none" });
              }}
            >
              <option value="none">Keep original size</option>
              <option value="px">Exact pixels</option>
              <option value="percent">Percentage</option>
              <option value="longest">Longest side</option>
              <optgroup label="Presets">
                {SIZE_PRESETS.map((p) => (
                  <option key={p.id} value={`preset:${p.id}`}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            </Select>
          </Field>
          {e.resize.mode === "px" && (
            <div className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-1">
              <Field title="Width" htmlFor="cv-w">
                <Input
                  id="cv-w"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder="auto"
                  value={e.resize.width ?? ""}
                  onChange={(ev) => e.resize.mode === "px" && setResize({ ...e.resize, width: ev.target.value ? Number(ev.target.value) : null })}
                />
              </Field>
              <Field title="Height" htmlFor="cv-h">
                <Input
                  id="cv-h"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  placeholder="auto"
                  value={e.resize.height ?? ""}
                  onChange={(ev) => e.resize.mode === "px" && setResize({ ...e.resize, height: ev.target.value ? Number(ev.target.value) : null })}
                />
              </Field>
              <p className="col-span-2 text-xs text-ink-3">Leave one empty to keep the proportions.</p>
            </div>
          )}
          {e.resize.mode === "percent" && (
            <Field title={`Scale · ${e.resize.percent}%`} htmlFor="cv-pct" className="col-span-2 sm:col-span-1">
              <input id="cv-pct" type="range" min={5} max={200} step={5} value={e.resize.percent} onChange={(ev) => setResize({ mode: "percent", percent: Number(ev.target.value) })} className="w-full accent-[var(--accent)]" />
            </Field>
          )}
          {e.resize.mode === "longest" && (
            <Field title="Longest side (px)" htmlFor="cv-long" className="col-span-2 sm:col-span-1">
              <Input id="cv-long" type="number" inputMode="numeric" min={16} value={e.resize.px} onChange={(ev) => setResize({ mode: "longest", px: Number(ev.target.value) || 0 })} />
              <p className="text-xs text-ink-3">Smaller images are never enlarged.</p>
            </Field>
          )}
          {e.resize.mode === "preset" && SIZE_PRESETS.find((p) => p.id === (e.resize as { id: string }).id)?.kind === "exact" && (
            <Field title="Fit" className="col-span-2 sm:col-span-1">
              <div data-testid="converter-fit">
                <Segmented
                  ariaLabel="Fit"
                  value={e.resize.fit}
                  onChange={(fit) => e.resize.mode === "preset" && setResize({ ...e.resize, fit })}
                  options={[
                    { value: "cover", label: "Fill (crop)" },
                    { value: "contain", label: "Whole photo" },
                  ]}
                />
              </div>
            </Field>
          )}
          {e.resize.mode === "preset" && (e.resize.id === "passport" || e.resize.id === "us-passport") && (
            <p className="col-span-2 text-xs text-ink-3">Print at “actual size” (300 dpi). Use Crop first to centre the face.</p>
          )}
        </div>
      )}

      {tab === "crop" && (
        <div className="space-y-3" data-testid="converter-crop">
          <div className="flex flex-wrap gap-1.5">
            {CROP_RATIOS.map((c) => (
              <Chip key={c.id} active={cropId === c.id} onClick={() => pickCrop(c.id)} testId={`crop-${c.id}`}>
                {c.label}
              </Chip>
            ))}
          </div>
          {cropId === "custom" && (
            <div className="grid max-w-xs grid-cols-[1fr_auto_1fr] items-end gap-2">
              <Field title="Width" htmlFor="cv-cw">
                <Input
                  id="cv-cw"
                  type="number"
                  min={1}
                  value={customW}
                  onChange={(ev) => {
                    setCustomW(ev.target.value);
                    const r = (Number(ev.target.value) || 1) / (Number(customH) || 1);
                    setEdit({ crop: { mode: "ratio", ratio: r, cx: 0.5, cy: 0.5, k: 1 } });
                  }}
                />
              </Field>
              <span className="pb-3 text-ink-3">:</span>
              <Field title="Height" htmlFor="cv-ch">
                <Input
                  id="cv-ch"
                  type="number"
                  min={1}
                  value={customH}
                  onChange={(ev) => {
                    setCustomH(ev.target.value);
                    const r = (Number(customW) || 1) / (Number(ev.target.value) || 1);
                    setEdit({ crop: { mode: "ratio", ratio: r, cx: 0.5, cy: 0.5, k: 1 } });
                  }}
                />
              </Field>
            </div>
          )}
          <p className="text-xs text-ink-3">
            {e.crop.mode === "none" ? "Pick a shape, then drag the box on the preview." : "Drag the box or its corners on the preview. Every image is cropped the same way, centred on its own shape."}
          </p>
        </div>
      )}

      {tab === "rotate" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ToolButton onClick={() => rotate(-90)} icon={<RotateCcw className="h-5 w-5" />} label="Left 90°" />
          <ToolButton onClick={() => rotate(90)} icon={<RotateCw className="h-5 w-5" />} label="Right 90°" />
          <ToolButton active={e.flipH} onClick={() => setEdit({ flipH: !e.flipH })} icon={<FlipHorizontal2 className="h-5 w-5" />} label="Flip horizontal" />
          <ToolButton active={e.flipV} onClick={() => setEdit({ flipV: !e.flipV })} icon={<FlipVertical2 className="h-5 w-5" />} label="Flip vertical" />
          <p className="col-span-2 text-xs text-ink-3 sm:col-span-4">
            Rotation now: {e.rotate}°. Tip: each file in the list also has its own rotate button.
          </p>
        </div>
      )}

      {tab === "mark" && (
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <Switch checked={!!wm} onChange={(on) => setEdit({ watermark: on ? { text: "© Deftly", pos: "br", opacity: 0.6, size: 5, color: "light" } : null })} label="Add a text watermark" description="Stamped onto every image." />
          </div>
          {wm && (
            <>
              <Field title="Text" htmlFor="cv-wm" className="col-span-2">
                <Input id="cv-wm" value={wm.text} maxLength={80} onChange={(ev) => setWm({ text: ev.target.value })} placeholder="© Your name" />
              </Field>
              <Field title="Position" htmlFor="cv-wm-pos">
                <Select id="cv-wm-pos" value={wm.pos} onChange={(ev) => setWm({ pos: ev.target.value as WatermarkPos })}>
                  <option value="br">Bottom right</option>
                  <option value="bc">Bottom centre</option>
                  <option value="bl">Bottom left</option>
                  <option value="c">Centre</option>
                  <option value="tr">Top right</option>
                  <option value="tc">Top centre</option>
                  <option value="tl">Top left</option>
                  <option value="tile">Repeat (tiled)</option>
                </Select>
              </Field>
              <Field title="Colour" htmlFor="cv-wm-color">
                <Select id="cv-wm-color" value={wm.color} onChange={(ev) => setWm({ color: ev.target.value as "light" | "dark" })}>
                  <option value="light">White</option>
                  <option value="dark">Black</option>
                </Select>
              </Field>
              <Field title={`Opacity · ${Math.round(wm.opacity * 100)}%`} htmlFor="cv-wm-op">
                <input id="cv-wm-op" type="range" min={10} max={100} step={5} value={Math.round(wm.opacity * 100)} onChange={(ev) => setWm({ opacity: Number(ev.target.value) / 100 })} className="w-full accent-[var(--accent)]" />
              </Field>
              <Field title={`Size · ${wm.size}%`} htmlFor="cv-wm-size">
                <input id="cv-wm-size" type="range" min={2} max={20} step={1} value={wm.size} onChange={(ev) => setWm({ size: Number(ev.target.value) })} className="w-full accent-[var(--accent)]" />
              </Field>
            </>
          )}
        </div>
      )}

      {tab === "name" && (
        <div className="grid grid-cols-2 gap-4">
          <Field title="File names" htmlFor="cv-rename" className="col-span-2">
            <Input id="cv-rename" value={e.rename} onChange={(ev) => setEdit({ rename: ev.target.value })} placeholder="{name}" data-testid="converter-rename" />
            <div className="flex flex-wrap gap-1.5">
              {["{name}", "{name}-{n}", "photo-{nnn}", "{name}_{w}x{h}", "{date}-{n}"].map((p) => (
                <button key={p} type="button" onClick={() => setEdit({ rename: p })} className="rounded-full bg-surface-2 px-2.5 py-1 font-mono text-[11px] text-ink-2 hover:text-ink">
                  {p}
                </button>
              ))}
            </div>
            <p className="text-xs text-ink-3">
              <code>{"{name}"}</code> original name · <code>{"{n}"}</code> number · <code>{"{nnn}"}</code> 001 · <code>{"{w}"}</code>/<code>{"{h}"}</code> size · <code>{"{date}"}</code>
            </p>
          </Field>
          <div className="col-span-2 space-y-2">
            <Switch
              checked={e.stripMetadata}
              onChange={(v) => setEdit({ stripMetadata: v })}
              label="Remove hidden info (recommended)"
              description="Strips GPS location, camera details and dates before you share."
            />
            <p className="flex items-start gap-1.5 text-xs text-ink-3">
              <MapPinOff className="mt-px h-3.5 w-3.5 shrink-0 text-success" />
              {e.stripMetadata ? "Location is removed from every image 🔒" : "Info is kept for JPG → JPG only; other formats always start clean."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolButton({ onClick, icon, label: text, active }: { onClick: () => void; icon: ReactNode; label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        haptic("tick");
        onClick();
      }}
      className={cn(
        "flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition",
        active ? "border-transparent bg-[var(--p-converter)] text-ink ring-2 ring-accent" : "border-line bg-surface text-ink-2 hover:text-ink",
      )}
    >
      {icon}
      {text}
    </button>
  );
}
