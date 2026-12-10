"use client";
/**
 * Reminder tones, synthesised with the Web Audio API (no audio files to download).
 * Each tone is a few soft notes with a quick attack and gentle decay.
 */
import type { ToneId } from "./notes-model";

interface Note {
  /** Frequency in Hz. */
  f: number;
  /** Start time (s) from the beginning of the tone. */
  at: number;
  /** Length (s). */
  len: number;
  wave?: OscillatorType;
  /** Relative loudness 0–1. */
  vol?: number;
  /** Optional pitch glide target (Hz). */
  to?: number;
}

export const TONES: { id: ToneId; name: string; emoji: string; notes: Note[] }[] = [
  { id: "chime", name: "Chime", emoji: "🎐", notes: [{ f: 1046.5, at: 0, len: 1.2 }, { f: 1318.5, at: 0.18, len: 1.2 }, { f: 1568, at: 0.36, len: 1.6 }] },
  {
    id: "marimba",
    name: "Marimba",
    emoji: "🪵",
    notes: [
      { f: 523.25, at: 0, len: 0.35, wave: "triangle" },
      { f: 659.25, at: 0.14, len: 0.35, wave: "triangle" },
      { f: 783.99, at: 0.28, len: 0.35, wave: "triangle" },
      { f: 1046.5, at: 0.42, len: 0.6, wave: "triangle" },
    ],
  },
  { id: "bell", name: "Bell", emoji: "🔔", notes: [{ f: 880, at: 0, len: 2.2 }, { f: 1760, at: 0, len: 1.2, vol: 0.25 }, { f: 2637, at: 0, len: 0.8, vol: 0.12 }] },
  {
    id: "bubble",
    name: "Bubbles",
    emoji: "🫧",
    notes: [
      { f: 400, to: 900, at: 0, len: 0.16 },
      { f: 500, to: 1100, at: 0.18, len: 0.16 },
      { f: 600, to: 1300, at: 0.36, len: 0.2 },
    ],
  },
  {
    id: "harp",
    name: "Harp",
    emoji: "🪕",
    notes: [392, 493.88, 587.33, 739.99, 880].map((f, i) => ({ f, at: i * 0.09, len: 1.1, wave: "triangle" as const, vol: 0.8 })),
  },
  {
    id: "sunrise",
    name: "Sunrise",
    emoji: "🌅",
    notes: [
      { f: 261.63, at: 0, len: 1.6, vol: 0.6 },
      { f: 329.63, at: 0.3, len: 1.4, vol: 0.6 },
      { f: 392, at: 0.6, len: 1.2, vol: 0.7 },
      { f: 523.25, at: 0.9, len: 1.4, vol: 0.8 },
    ],
  },
  {
    id: "digital",
    name: "Digital",
    emoji: "📟",
    notes: [
      { f: 1200, at: 0, len: 0.09, wave: "square", vol: 0.35 },
      { f: 1200, at: 0.16, len: 0.09, wave: "square", vol: 0.35 },
      { f: 1600, at: 0.32, len: 0.14, wave: "square", vol: 0.35 },
    ],
  },
  {
    id: "softpulse",
    name: "Soft pulse",
    emoji: "💗",
    notes: [
      { f: 440, at: 0, len: 0.5, vol: 0.7 },
      { f: 440, at: 0.6, len: 0.5, vol: 0.7 },
      { f: 554.37, at: 1.2, len: 0.8, vol: 0.7 },
    ],
  },
];

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  ctx ??= new Ctx();
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

/** Plays a tone at `volume` (0–1). Returns its length in seconds (0 if audio isn't available). */
export function playTone(id: ToneId, volume = 0.7): number {
  const c = audio();
  const tone = TONES.find((t) => t.id === id) ?? TONES[0];
  if (!c || volume <= 0) return 0;
  const master = c.createGain();
  master.gain.value = Math.min(1, Math.max(0, volume)) * 0.35;
  master.connect(c.destination);
  const t0 = c.currentTime + 0.02;
  let end = 0;
  for (const n of tone.notes) {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = n.wave ?? "sine";
    osc.frequency.setValueAtTime(n.f, t0 + n.at);
    if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t0 + n.at + n.len);
    const peak = n.vol ?? 1;
    g.gain.setValueAtTime(0.0001, t0 + n.at);
    g.gain.exponentialRampToValueAtTime(peak, t0 + n.at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.len);
    osc.connect(g).connect(master);
    osc.start(t0 + n.at);
    osc.stop(t0 + n.at + n.len + 0.05);
    end = Math.max(end, n.at + n.len);
  }
  window.setTimeout(() => master.disconnect(), (end + 0.3) * 1000);
  return end;
}

/** Browsers only allow audio after a tap; call this from a click to unlock it for later reminders. */
export function unlockAudio() {
  audio();
}
