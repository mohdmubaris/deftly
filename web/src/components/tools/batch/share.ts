"use client";
import { toast } from "sonner";
import { haptic } from "@/lib/client/haptics";

/** Web Share API with files (phones, Safari, Edge…). Files go straight from this device to the app you pick. */

export function toFile(blob: Blob, name: string): File {
  return blob instanceof File && blob.name === name ? blob : new File([blob], name, { type: blob.type || "application/octet-stream" });
}

export function canShareFiles(files: File[]): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof navigator.canShare !== "function" || !files.length) return false;
  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}

/** Opens the share sheet. Returns false when sharing isn't possible (caller can offer a download instead). */
export async function shareFiles(files: File[], title = "From Snapdeft"): Promise<boolean> {
  if (!canShareFiles(files)) {
    toast.message("Sharing isn't available here", { description: "Download instead — then send it from your Files app, or keep a copy in iCloud Drive or Google Drive." });
    return false;
  }
  try {
    await navigator.share({ files, title });
    haptic("success");
    return true;
  } catch (e) {
    if ((e as Error).name !== "AbortError") toast.error("Couldn't open sharing. Try downloading instead");
    return false;
  }
}
