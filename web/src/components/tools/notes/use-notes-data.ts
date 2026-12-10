"use client";
import { useCallback, useEffect, useState } from "react";
import { loadAll, onNotesChange, type NotesData } from "@/lib/client/notes-db";

/** Live view of the on-device notes database (updates on changes from this and other tabs). */
export function useNotesData() {
  const [data, setData] = useState<NotesData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await loadAll());
      setError(null);
    } catch (e) {
      setError((e as Error).message || "Couldn't open your notes on this device.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load from IndexedDB after mount
    void reload();
    return onNotesChange(() => void reload());
  }, [reload]);

  return { data, error, reload };
}

/** A ticking "now" so Today/overdue views roll over at midnight without a reload. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
