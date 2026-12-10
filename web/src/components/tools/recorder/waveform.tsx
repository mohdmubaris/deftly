"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils/cn";
import { rmsLevel } from "./recorder-utils";

const STEP = 5; // px between bar starts
const BAR = 3; // bar width (px)
const SAMPLE_MS = 55; // one new bar per ~55 ms → calm scroll

/**
 * Live scrolling waveform drawn from an AnalyserNode (DPR-aware canvas, follows the accent colour).
 * Keeps its history while paused; resets when a new recording (new analyser) starts.
 */
export function Waveform({ analyser, running, className }: { analyser: AnalyserNode | null; running: boolean; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runningRef = useRef(running);
  const levelsRef = useRef<number[]>([]);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (analyser) levelsRef.current = [];
    const data = analyser ? new Uint8Array(analyser.fftSize) : null;
    let color = "";
    let frame = 0;
    let raf = 0;
    let lastPush = 0;
    let peak = 0;

    const readColor = () => {
      const cs = getComputedStyle(canvas);
      color = cs.getPropertyValue("--accent").trim() || cs.color;
    };
    readColor();

    const draw = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      if (++frame % 60 === 0) readColor();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const max = Math.max(1, Math.ceil(w / STEP));
      if (analyser && data && runningRef.current) {
        analyser.getByteTimeDomainData(data);
        peak = Math.max(peak, rmsLevel(data));
        if (now - lastPush >= SAMPLE_MS) {
          const levels = levelsRef.current;
          levels.push(peak);
          if (levels.length > max) levels.splice(0, levels.length - max);
          peak = 0;
          lastPush = now;
        }
      }

      const levels = levelsRef.current;
      const mid = h / 2;
      ctx.fillStyle = color;
      for (let i = 0; i < max; i++) {
        const lvl = levels[levels.length - 1 - i];
        const x = w - (i + 1) * STEP;
        if (x < -BAR) break;
        const amp = lvl === undefined ? 0 : Math.min(1, Math.pow(lvl * 3, 0.8));
        const bh = Math.max(3, amp * (h - 6));
        ctx.globalAlpha = lvl === undefined ? 0.16 : (runningRef.current ? 0.4 : 0.3) + 0.6 * (1 - i / max);
        const y = mid - bh / 2;
        if (typeof ctx.roundRect === "function") {
          ctx.beginPath();
          ctx.roundRect(x, y, BAR, bh, BAR / 2);
          ctx.fill();
        } else ctx.fillRect(x, y, BAR, bh);
      }
      ctx.globalAlpha = 1;
      // Keep animating only while there is a live source; otherwise one static frame is enough.
      if (analyser) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => !analyser && requestAnimationFrame(draw)) : null;
    ro?.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [analyser]);

  return <canvas ref={canvasRef} data-testid="rec-waveform" aria-hidden className={cn("block h-24 w-full", className)} />;
}
