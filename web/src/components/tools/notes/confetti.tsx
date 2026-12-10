"use client";
import { motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";

const COLORS = ["#E5243B", "#7A0A16", "#FFD166", "#06D6A0", "#4CC9F0", "#B794F4", "#FF8FA3"];

/** A light, one-shot confetti burst (about 40 pieces, ~1.6 s). Renders nothing for reduced motion. */
export function ConfettiBurst({ burstKey }: { burstKey: number }) {
  const reduce = useReducedMotion();
  const pieces = useMemo(() => {
    // Deterministic per burst so renders are pure.
    let seed = burstKey * 9301 + 49297;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: 40 }, (_, i) => ({
      id: i,
      x: (rnd() - 0.5) * 520,
      y: -(160 + rnd() * 260),
      r: (rnd() - 0.5) * 720,
      c: COLORS[i % COLORS.length],
      w: 6 + rnd() * 6,
      d: rnd() * 0.15,
    }));
  }, [burstKey]);
  if (!burstKey || reduce) return null;
  return (
    <div key={burstKey} aria-hidden className="pointer-events-none fixed inset-x-0 bottom-1/3 z-[70] flex justify-center">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute rounded-[2px]"
          style={{ background: p.c, width: p.w, height: p.w * 0.45 }}
          initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 420], rotate: p.r, opacity: [1, 1, 0] }}
          transition={{ duration: 1.6, delay: p.d, ease: "easeOut", times: [0, 0.4, 1] }}
        />
      ))}
    </div>
  );
}
