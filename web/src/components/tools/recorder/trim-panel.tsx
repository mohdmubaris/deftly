"use client";
import { Play, Scissors, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { clampTrim, encodeWav, formatTimestamp } from "./recorder-utils";

const TRIM_RATE = 22_050; // mono 22 kHz WAV: clear speech, small enough to transcribe

export interface TrimResult {
  blob: Blob;
  durationSec: number;
  start: number;
  end: number;
}

/** Free, on-device trimming (render with `key={clip.url}` so a new clip starts fresh): pick a start and end, preview, then cut to a new WAV file. */
export function TrimPanel({ blob, url, onTrimmed }: { blob: Blob; url: string; onTrimmed: (r: TrimResult) => void }) {
  const [open, setOpen] = useState(false);
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [range, setRange] = useState({ start: 0, end: 0 });
  const [previewing, setPreviewing] = useState(false);
  const previewRef = useRef<HTMLAudioElement>(null);

  useEffect(() => () => previewRef.current?.pause(), []);

  const load = async () => {
    if (buffer || loading) return;
    setLoading(true);
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      try {
        const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
        setBuffer(decoded);
        setRange({ start: 0, end: decoded.duration });
      } finally {
        void ctx.close().catch(() => undefined);
      }
    } catch {
      toast.error("This audio can't be trimmed in this browser. Try a recording made here, or an MP3/WAV file.");
    } finally {
      setLoading(false);
    }
  };

  const duration = buffer?.duration ?? 0;
  const set = (start: number, end: number) => setRange(clampTrim(start, end, duration));

  const preview = () => {
    if (previewing) {
      previewRef.current?.pause();
      setPreviewing(false);
      return;
    }
    const a = previewRef.current;
    if (!a) return;
    a.currentTime = range.start;
    void a.play().then(
      () => setPreviewing(true),
      () => setPreviewing(false),
    );
  };

  const apply = async () => {
    if (!buffer) return;
    const { start, end } = range;
    if (start <= 0.05 && end >= duration - 0.05) {
      toast("Nothing to trim yet ✂️", { description: "Move the start or end handles first." });
      return;
    }
    previewRef.current?.pause();
    setPreviewing(false);
    setWorking(true);
    try {
      const len = end - start;
      const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(len * TRIM_RATE)), TRIM_RATE);
      const src = off.createBufferSource();
      src.buffer = buffer;
      src.connect(off.destination);
      src.start(0, start, len);
      const rendered = await off.startRendering();
      const wav = new Blob([encodeWav([rendered.getChannelData(0)], TRIM_RATE)], { type: "audio/wav" });
      onTrimmed({ blob: wav, durationSec: rendered.duration, start, end });
    } catch {
      toast.error("Couldn't trim this audio. Please try again.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <details
      className="mt-4 rounded-[18px] border border-line p-4"
      open={open}
      onToggle={(e) => {
        const isOpen = e.currentTarget.open;
        setOpen(isOpen);
        if (isOpen) void load();
      }}
    >
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink" data-testid="rec-trim-toggle">
        <Scissors className="h-4 w-4 text-accent" /> Trim
        <span className="font-normal text-ink-3">— free, on this device</span>
      </summary>
      <audio
        ref={previewRef}
        src={url}
        preload="none"
        hidden
        onTimeUpdate={(e) => {
          if (previewing && e.currentTarget.currentTime >= range.end) {
            e.currentTarget.pause();
            setPreviewing(false);
          }
        }}
        onEnded={() => setPreviewing(false)}
      />
      <div className="mt-4">
        {loading || !buffer ? (
          loading ? (
            <div className="flex items-center gap-3 text-sm text-ink-2">
              <LensLoader size={28} label="Reading the audio" /> Reading the audio…
            </div>
          ) : null
        ) : (
          <div className="space-y-4" data-testid="rec-trim">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-ink">
                Start <span className="font-mono tabular-nums text-ink-2">{formatTimestamp(range.start)}</span>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={range.start}
                  onChange={(e) => set(Number(e.target.value), range.end)}
                  aria-valuetext={formatTimestamp(range.start)}
                  data-testid="rec-trim-start"
                  className="mt-2 w-full accent-[var(--accent)]"
                />
              </label>
              <label className="block text-sm font-medium text-ink">
                End <span className="font-mono tabular-nums text-ink-2">{formatTimestamp(range.end)}</span>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={0.1}
                  value={range.end}
                  onChange={(e) => set(range.start, Number(e.target.value))}
                  aria-valuetext={formatTimestamp(range.end)}
                  data-testid="rec-trim-end"
                  className="mt-2 w-full accent-[var(--accent)]"
                />
              </label>
            </div>
            <div className="relative h-2 rounded-full bg-surface-2" aria-hidden>
              <span
                className="bg-accent absolute inset-y-0 rounded-full"
                style={{ insetInlineStart: `${(range.start / (duration || 1)) * 100}%`, width: `${((range.end - range.start) / (duration || 1)) * 100}%` }}
              />
            </div>
            <p className="text-sm text-ink-2">
              Keeping {formatTimestamp(range.end - range.start)} of {formatTimestamp(duration)}.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={preview} data-testid="rec-trim-preview">
                {previewing ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />} {previewing ? "Stop" : "Preview"}
              </Button>
              <Button size="sm" onClick={apply} disabled={working} data-testid="rec-trim-apply">
                {working ? <LensLoader size={16} label="Trimming" /> : <Scissors className="h-4 w-4" />} Apply trim
              </Button>
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
