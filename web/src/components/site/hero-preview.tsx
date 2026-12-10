"use client";
import { Check, FileText, ImageIcon, Mic } from "lucide-react";
import { useEffect, useState } from "react";
import { Sparkle } from "./ai-badge";

const ROWS = [
  { icon: ImageIcon, name: "IMG_2041.HEIC", action: "Convert to JPG", before: "3.9 MB", after: "1.2 MB", ai: false, color: "#0b6f94" },
  { icon: FileText, name: "receipt-march.jpg", action: "Scan to PDF", before: "4.8 MB", after: "312 KB", ai: false, color: "#c8283a" },
  { icon: Mic, name: "Team sync.m4a", action: "Voice note → to-dos", before: "18 min", after: "5 to-dos", ai: true, color: "#8a6200" },
];
const STEP_MS = 1400;

/**
 * Hero moment: one real screen of the product — a batch of files processed on the device, one after
 * another, in a calm loop. A paper receipt (drawn in code) rests on the window with a scan line.
 */
export function HeroPreview() {
  // phase 0..ROWS.length: rows below `phase` are done, row `phase` is working; a pause at the end.
  const [phase, setPhase] = useState(ROWS.length);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setPhase((p) => (p >= ROWS.length + 2 ? 0 : p + 1)), STEP_MS);
    return () => clearInterval(t);
  }, []);
  const doneCount = Math.min(phase, ROWS.length);

  return (
    <div className="relative mx-auto w-full max-w-[560px] pt-0 sm:pt-20 lg:me-0">
      {/* Paper receipt — the physical thing being scanned */}
      <div aria-hidden className="absolute end-8 top-0 z-10 hidden w-[128px] animate-float overflow-hidden rounded-[4px] bg-[#fffdf8] p-3 shadow-[0_12px_28px_rgb(0_0_0/0.14),0_1px_2px_rgb(0_0_0/0.08)] sm:block">
        <span className="anim-scan absolute inset-x-0 top-0 h-px bg-[#c8283a] shadow-[0_0_0_1px_rgb(200_40_58/0.15)] [--scan-h:150px]" />
        <div className="h-1.5 w-12 rounded-full bg-[#2b2722]" />
        <div className="mt-1 h-1 w-16 rounded-full bg-[#cfc8bc]" />
        <div className="mt-3 space-y-1.5">
          {[70, 52, 64, 40, 58].map((w, i) => (
            <div key={i} className="flex justify-between gap-2">
              <span className="h-1 rounded-full bg-[#d9d3c8]" style={{ width: `${w}%` }} />
              <span className="h-1 w-5 rounded-full bg-[#b9b1a4]" />
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-dashed border-[#cfc8bc] pt-2">
          <div className="flex justify-between">
            <span className="h-1.5 w-8 rounded-full bg-[#2b2722]" />
            <span className="h-1.5 w-7 rounded-full bg-[#2b2722]" />
          </div>
        </div>
      </div>

      {/* App window */}
      <div className="relative overflow-hidden rounded-[16px] border border-line bg-surface shadow-[0_24px_48px_-24px_rgb(0_0_0/0.18)]">
        <div className="flex h-11 items-center gap-2 border-b border-line px-4">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />
          </span>
          <span className="ms-2 text-[13px] text-ink-2">Batch · 3 files</span>
          <span className="readout">· on this device</span>
          <span className="readout ms-auto tabular">{doneCount}/{ROWS.length}</span>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r, i) => {
            const done = i < phase;
            const working = i === phase;
            return (
              <li key={r.name} className="relative flex items-center gap-3 px-4 py-3.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] text-white" style={{ background: r.color }}>
                  <r.icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{r.name}</p>
                  <p className="flex items-center gap-1 text-[13px] text-ink-3">
                    {r.ai && <Sparkle className="h-3 w-3 text-accent" />}
                    {working ? "Working…" : r.action}
                  </p>
                </div>
                <span className="readout hidden whitespace-nowrap sm:inline">
                  {r.before} <span className="text-ink-2">→</span>{" "}
                  <span className={done ? "text-ink transition-colors" : "text-ink-3"}>{done ? r.after : "…"}</span>
                </span>
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full transition-[background-color,transform] duration-300 ${done ? "scale-100 bg-accent text-accent-ink" : "scale-90 border border-line-strong text-transparent"}`}
                  aria-label={done ? "Done" : "Waiting"}
                >
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
                {working && <span key={phase} className="anim-fill absolute inset-x-0 bottom-0 h-0.5 bg-accent [animation-duration:1.3s]" aria-hidden />}
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-line bg-paper px-4 py-3">
          <span className="readout">Stored on our servers: 0 bytes</span>
          <span className="rounded-[8px] bg-ink px-3 py-1.5 text-[13px] text-paper">Save all</span>
        </div>
      </div>
    </div>
  );
}
