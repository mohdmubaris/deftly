"use client";
import { useEffect, useRef } from "react";

/** Accepts files pasted anywhere on the page (⌘V / Ctrl+V), except into text fields. */
export function usePasteFiles(onFiles: (files: File[]) => void, enabled = true) {
  const cb = useRef(onFiles);
  useEffect(() => {
    cb.current = onFiles;
  });
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, [contenteditable='true']") || e.defaultPrevented)) return;
      // A focused <Dropzone> handles its own paste.
      if (t?.matches?.("[role='button']") && t.querySelector("input[type='file']")) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (!files.length) return;
      e.preventDefault();
      cb.current(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled]);
}
