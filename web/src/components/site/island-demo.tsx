"use client";
import { AudioLines, Check, QrCode, Shrink } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

const STATES = ["record", "compress", "scan"] as const;
type State = (typeof STATES)[number];

function Bars() {
  return (
    <span className="flex h-4 items-end gap-[3px]" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-[#ff5468]"
          animate={{ height: ["30%", "100%", "45%", "80%", "30%"] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.12, ease: "easeInOut" }}
        />
      ))}
    </span>
  );
}

function Ring({ value }: { value: number }) {
  const c = 2 * Math.PI * 8;
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5 -rotate-90" aria-hidden>
      <circle cx="10" cy="10" r="8" fill="none" stroke="rgb(255 255 255 / 0.15)" strokeWidth="3" />
      <circle cx="10" cy="10" r="8" fill="none" stroke="#ff3b52" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
}

/** A looping Dynamic Island demo: recording → compressing → scanned. */
export function IslandDemo() {
  const [i, setI] = useState(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 100);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % STATES.length), 3600);
    return () => clearInterval(t);
  }, []);
  const state: State = STATES[i];
  const secs = Math.floor(tick / 10) % 60;
  const pct = ((tick % 36) + 1) / 36;
  const wide = state !== "scan";
  return (
    <motion.div
      layout
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className="mx-auto flex h-9 items-center justify-between gap-3 rounded-full bg-black px-3 text-white shadow-lg"
      style={{ width: wide ? 230 : 170 }}
      aria-label="Dynamic Island preview"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={state} initial={{ opacity: 0, scale: 0.6, filter: "blur(4px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, scale: 0.6, filter: "blur(4px)" }} className="flex w-full items-center justify-between gap-2 text-[12px] font-semibold">
          {state === "record" && (
            <>
              <span className="flex items-center gap-1.5">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inset-0 animate-ripple rounded-full bg-[#ff3b52]" />
                  <span className="relative h-2.5 w-2.5 rounded-full bg-[#ff3b52]" />
                </span>
                <AudioLines className="h-3.5 w-3.5 text-spark" />
              </span>
              <Bars />
              <span className="font-mono tabular-nums text-spark">0:{String(secs).padStart(2, "0")}</span>
            </>
          )}
          {state === "compress" && (
            <>
              <Shrink className="h-3.5 w-3.5 text-spark" />
              <span className="truncate">video.mp4 → 15.8 MB</span>
              <Ring value={pct} />
            </>
          )}
          {state === "scan" && (
            <>
              <QrCode className="h-3.5 w-3.5 text-spark" />
              <span>Wi-Fi joined</span>
              <Check className="h-4 w-4 text-[#3dd9a4]" strokeWidth={3} />
            </>
          )}
        </motion.span>
      </AnimatePresence>
    </motion.div>
  );
}
