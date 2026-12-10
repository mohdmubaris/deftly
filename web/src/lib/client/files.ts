"use client";
import { toast } from "sonner";
import type { ToolId } from "@/lib/tools";
import { track } from "./analytics";
import { haptic } from "./haptics";
import { keepInBrowser, saveLocalFile } from "./local-store";

/** Triggers a normal browser download (goes to the user's Downloads folder). */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Downloads a result and, if the user has "Keep results in this browser" on, also stores it in
 * this browser's IndexedDB (never on our servers). Shows a toast that says where it went.
 */
export async function deliverResult(blob: Blob, name: string, tool: ToolId, meta?: Record<string, unknown>, opts: { download?: boolean } = {}) {
  if (opts.download !== false) downloadBlob(blob, name);
  track("tool_use", { tool, action: typeof meta?.format === "string" ? `save-${meta.format}` : name.split(".").pop() ? `save-${name.split(".").pop()}` : "save" }); // anonymous count only — no file data
  const kept = keepInBrowser() ? await saveLocalFile(blob, name, tool, meta) : false;
  haptic("success");
  toast.success(opts.download === false ? "Saved" : "Downloaded", {
    description: kept ? "Also kept in this browser only — see My files." : "Saved to your Downloads. Nothing was kept online.",
  });
  return kept;
}

export const readAsArrayBuffer = (f: Blob) => f.arrayBuffer();

export function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image couldn't be opened."));
    img.src = url;
  });
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't create the image."))), type, quality));
}
