"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { newId } from "@/lib/client/local-store";
import {
  addBookmark as addMark,
  elapsedMs,
  labelBookmark as labelMark,
  pauseTimer,
  pickMimeType,
  removeBookmark as removeMark,
  resumeTimer,
  startTimer,
  type Bookmark,
  type TimerState,
} from "./recorder-utils";

export type RecorderPhase = "idle" | "starting" | "recording" | "paused";

export interface FinishedRecording {
  blob: Blob;
  mime: string;
  durationSec: number;
  bookmarks: Bookmark[];
}

/** Friendly message for getUserMedia / MediaRecorder failures. */
export function micErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access is blocked. Allow the microphone for this site in your browser settings, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found. Plug one in or upload an audio file instead.";
  if (name === "NotReadableError" || name === "AbortError") return "Your microphone is busy in another app. Close it there and try again.";
  return "Recording couldn't start. You can upload an audio file instead.";
}

/**
 * MediaRecorder + AnalyserNode lifecycle. Time excludes pauses; tracks and the AudioContext are always
 * released on stop, discard and unmount.
 */
export function useRecorder(onFinish: (r: FinishedRecording) => void) {
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);

  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<TimerState | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRef = useRef(false);
  const durationRef = useRef(0);
  const bookmarksRef = useRef<Bookmark[]>([]);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });

  const setMarks = useCallback((next: Bookmark[]) => {
    bookmarksRef.current = next;
    setBookmarks(next);
  }, []);

  const release = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
    setAnalyser(null);
  }, []);

  // Timer tick while recording (pauses are excluded by the timer model).
  useEffect(() => {
    if (phase !== "recording") return;
    const id = window.setInterval(() => {
      if (timerRef.current) setElapsed(elapsedMs(timerRef.current, performance.now()));
    }, 200);
    return () => window.clearInterval(id);
  }, [phase]);

  // Warn before leaving the page mid-recording.
  useEffect(() => {
    if (phase !== "recording" && phase !== "paused") return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  // Unmount: drop any in-progress recording and free the mic.
  useEffect(
    () => () => {
      discardRef.current = true;
      const rec = recRef.current;
      recRef.current = null;
      try {
        if (rec && rec.state !== "inactive") rec.stop();
      } catch {
        /* already stopped */
      }
      release();
    },
    [release],
  );

  const start = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("This browser can't record audio. Try a recent Chrome, Edge, Safari or Firefox — or upload a file instead.");
    }
    if (recRef.current) return;
    setPhase("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      setPhase("idle");
      throw new Error(micErrorMessage(e));
    }
    const mime = pickMimeType((t) => MediaRecorder.isTypeSupported(t));
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 64_000 });
    } catch {
      try {
        rec = new MediaRecorder(stream);
      } catch (e) {
        stream.getTracks().forEach((t) => t.stop());
        setPhase("idle");
        throw new Error(micErrorMessage(e));
      }
    }
    streamRef.current = stream;
    recRef.current = rec;
    chunksRef.current = [];
    discardRef.current = false;
    setMarks([]);
    setBytes(0);
    setElapsed(0);

    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) {
        chunksRef.current.push(e.data);
        setBytes((b) => b + e.data.size);
      }
    };
    rec.onstop = () => {
      const type = rec.mimeType || mime || "audio/webm";
      const blob = new Blob(chunksRef.current, { type });
      const discarded = discardRef.current;
      const marks = bookmarksRef.current;
      chunksRef.current = [];
      recRef.current = null;
      timerRef.current = null;
      release();
      setPhase("idle");
      setElapsed(0);
      setBytes(0);
      setMarks([]);
      if (!discarded && blob.size > 0) onFinishRef.current({ blob, mime: type, durationSec: durationRef.current, bookmarks: marks });
    };
    // If the mic disappears (unplugged, permission revoked) keep what we have.
    stream.getAudioTracks().forEach((t) =>
      t.addEventListener("ended", () => {
        const r = recRef.current;
        if (r && r.state !== "inactive") {
          if (timerRef.current) durationRef.current = elapsedMs(timerRef.current, performance.now()) / 1000;
          r.stop();
        }
      }),
    );

    // Live level meter for the waveform (optional — recording works without it).
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        const node = ctx.createAnalyser();
        node.fftSize = 1024;
        node.smoothingTimeConstant = 0.5;
        ctx.createMediaStreamSource(stream).connect(node);
        void ctx.resume().catch(() => undefined);
        ctxRef.current = ctx;
        setAnalyser(node);
      }
    } catch {
      /* no waveform */
    }

    rec.start(1000);
    timerRef.current = startTimer(performance.now());
    setPhase("recording");
  }, [release, setMarks]);

  const pause = useCallback(() => {
    const rec = recRef.current;
    if (!rec || rec.state !== "recording") return;
    rec.pause();
    if (timerRef.current) {
      timerRef.current = pauseTimer(timerRef.current, performance.now());
      setElapsed(elapsedMs(timerRef.current, performance.now()));
    }
    setPhase("paused");
  }, []);

  const resume = useCallback(() => {
    const rec = recRef.current;
    if (!rec || rec.state !== "paused") return;
    rec.resume();
    if (timerRef.current) timerRef.current = resumeTimer(timerRef.current, performance.now());
    setPhase("recording");
  }, []);

  const stop = useCallback(() => {
    const rec = recRef.current;
    if (!rec || rec.state === "inactive") return;
    if (timerRef.current) durationRef.current = elapsedMs(timerRef.current, performance.now()) / 1000;
    discardRef.current = false;
    rec.stop();
  }, []);

  const discard = useCallback(() => {
    const rec = recRef.current;
    discardRef.current = true;
    if (rec && rec.state !== "inactive") rec.stop();
    else release();
  }, [release]);

  const bookmark = useCallback(() => {
    if (!timerRef.current) return null;
    const t = elapsedMs(timerRef.current, performance.now()) / 1000;
    const before = bookmarksRef.current;
    const next = addMark(before, t, newId());
    setMarks(next);
    return next === before ? null : t;
  }, [setMarks]);

  const labelBookmark = useCallback((id: string, label: string) => setMarks(labelMark(bookmarksRef.current, id, label)), [setMarks]);
  const removeBookmark = useCallback((id: string) => setMarks(removeMark(bookmarksRef.current, id)), [setMarks]);

  return { phase, elapsed, bytes, analyser, bookmarks, start, pause, resume, stop, discard, bookmark, labelBookmark, removeBookmark };
}
