import { DEFAULT_CREDITS } from "@/lib/ai-pricing";
/** Pure helpers for the voice recorder (no DOM access — unit tested in node). */

/** MediaRecorder formats in order of preference (best quality/size first, widest support last). */
export const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/wav"] as const;

/** First candidate the browser can record, or null to let the browser choose its default. */
export function pickMimeType(isTypeSupported: (type: string) => boolean, candidates: readonly string[] = MIME_CANDIDATES): string | null {
  for (const type of candidates) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      /* some browsers throw for unknown types */
    }
  }
  return null;
}

/** "audio/webm;codecs=opus" → "audio/webm". */
export function baseMime(mime: string): string {
  return (mime.split(";")[0] ?? "").trim().toLowerCase();
}

const EXT_BY_MIME: Record<string, string> = {
  "audio/webm": "webm",
  "video/webm": "webm",
  "audio/mp4": "m4a",
  "video/mp4": "mp4",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "application/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/flac": "flac",
  "audio/x-flac": "flac",
};

/** File extension for a recorded/uploaded audio type. Defaults to webm (Chrome/Firefox recorder default). */
export function extensionForMime(mime: string, fallback = "webm"): string {
  return EXT_BY_MIME[baseMime(mime)] ?? fallback;
}

/** "Team sync.final.m4a" → "m4a"; "" when there is no extension. */
export function extensionFromName(name: string): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : "";
}

/** "Team sync.m4a" → "Team sync". */
export function titleFromFileName(name: string): string {
  const t = name.replace(/\.[a-z0-9]{1,5}$/i, "").trim();
  return t || "Recording";
}

/** 5 → "0:05", 83.4 → "1:23", 3723 → "1:02:03". */
export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/* ───────────── Timer that excludes paused time ───────────── */

export interface TimerState {
  /** performance.now() when recording started */
  startedAt: number;
  /** total ms spent paused (finished pauses only) */
  pausedTotal: number;
  /** performance.now() when the current pause began, or null while running */
  pausedAt: number | null;
}

export const startTimer = (now: number): TimerState => ({ startedAt: now, pausedTotal: 0, pausedAt: null });

export function pauseTimer(t: TimerState, now: number): TimerState {
  return t.pausedAt === null ? { ...t, pausedAt: now } : t;
}

export function resumeTimer(t: TimerState, now: number): TimerState {
  return t.pausedAt === null ? t : { ...t, pausedTotal: t.pausedTotal + (now - t.pausedAt), pausedAt: null };
}

/** Elapsed recording time in ms (paused time excluded). */
export function elapsedMs(t: TimerState, now: number): number {
  const end = t.pausedAt ?? now;
  return Math.max(0, end - t.startedAt - t.pausedTotal);
}

/* ───────────── Bookmarks ───────────── */

export interface Bookmark {
  id: string;
  /** seconds from the start of the recording */
  t: number;
  label: string;
}

/** Adds a bookmark at `t` seconds (kept sorted). Ignores taps within `minGap` s of an existing one. */
export function addBookmark(list: Bookmark[], t: number, id: string, minGap = 0.75): Bookmark[] {
  const time = Math.max(0, Math.round(t * 10) / 10);
  if (list.some((b) => Math.abs(b.t - time) < minGap)) return list;
  return [...list, { id, t: time, label: "" }].sort((a, b) => a.t - b.t);
}

export function labelBookmark(list: Bookmark[], id: string, label: string): Bookmark[] {
  return list.map((b) => (b.id === id ? { ...b, label: label.slice(0, 80) } : b));
}

export function removeBookmark(list: Bookmark[], id: string): Bookmark[] {
  return list.filter((b) => b.id !== id);
}

/** Human label for a bookmark chip: "1:23 · Budget" or "Bookmark 2 · 1:23". */
export function bookmarkLabel(b: Bookmark, index: number): string {
  const label = b.label.trim();
  return label ? `${formatTimestamp(b.t)} · ${label}` : `Bookmark ${index + 1} · ${formatTimestamp(b.t)}`;
}

/* ───────────── Limits ───────────── */

export const mbToBytes = (mb: number) => mb * 1024 * 1024;

/** True when the recording is too big to send to the transcription endpoint. */
export function exceedsUploadLimit(bytes: number, maxUploadMb: number): boolean {
  return bytes > mbToBytes(maxUploadMb);
}

/** Root-mean-square level of an 8-bit time-domain buffer (128 = silence), scaled to 0..1. */
export function rmsLevel(data: ArrayLike<number>): number {
  if (!data.length) return 0;
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const v = (data[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / data.length));
}

/* ───────────── AI credits ───────────── */

/** Transcription is charged per started minute of audio. Null when the length is unknown. */
export function transcriptionCredits(durationSec: number | null | undefined, perMinute = DEFAULT_CREDITS.transcribeMinute): number | null {
  if (!durationSec || !Number.isFinite(durationSec) || durationSec <= 0) return null;
  return Math.max(1, Math.ceil(durationSec / 60)) * perMinute;
}

export const SUMMARY_CREDITS = 1;

/* ───────────── Trimming (free, on device) ───────────── */

/** Clamps a trim selection to the clip; keeps at least `minLen` seconds. */
export function clampTrim(start: number, end: number, duration: number, minLen = 0.5): { start: number; end: number } {
  const d = Math.max(0, duration);
  let s = Math.min(Math.max(0, start), d);
  let e = Math.min(Math.max(0, end), d);
  if (e < s) [s, e] = [e, s];
  if (e - s < minLen) {
    e = Math.min(d, s + minLen);
    s = Math.max(0, e - minLen);
  }
  return { start: s, end: e };
}

/** Bookmarks inside the kept range, re-timed from the new start. */
export function shiftBookmarks(list: Bookmark[], start: number, end: number): Bookmark[] {
  return list.filter((b) => b.t >= start && b.t <= end).map((b) => ({ ...b, t: Math.round((b.t - start) * 10) / 10 }));
}

/** 16-bit PCM WAV encoder (interleaves channels). */
export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const numCh = Math.max(1, channels.length);
  const len = channels[0]?.length ?? 0;
  const buf = new ArrayBuffer(44 + len * numCh * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + len * numCh * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, numCh, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * numCh * 2, true);
  v.setUint16(32, numCh * 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, len * numCh * 2, true);
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const x = Math.max(-1, Math.min(1, channels[c]?.[i] ?? 0));
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
      o += 2;
    }
  }
  return buf;
}
