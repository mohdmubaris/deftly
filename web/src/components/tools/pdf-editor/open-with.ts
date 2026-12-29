"use client";
/**
 * "Open with Snapdeft" for the installed web app:
 *  - file_handlers (manifest) → window.launchQueue hands us the files the user opened;
 *  - share_target (manifest) → a tiny service worker (public/pdf-share-sw.js) catches the shared files
 *    and keeps them in this browser's Cache Storage, so they never reach our server; we read and delete them here.
 */

export const SHARE_CACHE = "snapdeft-shared-files";
export const SW_URL = "/pdf-share-sw.js";
export const SW_SCOPE = "/tools/pdf-editor";

interface LaunchParams {
  files?: FileSystemFileHandle[];
}
interface LaunchQueue {
  setConsumer(fn: (p: LaunchParams) => void): void;
}

async function takeSharedFiles(): Promise<File[]> {
  if (typeof caches === "undefined") return [];
  const cache = await caches.open(SHARE_CACHE);
  const keys = await cache.keys();
  const files: File[] = [];
  for (const req of keys) {
    const res = await cache.match(req);
    await cache.delete(req);
    if (!res) continue;
    const blob = await res.blob();
    const name = decodeURIComponent(res.headers.get("X-File-Name") ?? "shared-file");
    files.push(new File([blob], name, { type: blob.type || res.headers.get("Content-Type") || "" }));
  }
  return files;
}

/** Registers the share-target worker and delivers launched/shared files. Returns a cleanup function. */
export function consumeLaunchFiles(onFiles: (files: File[]) => void): () => void {
  let alive = true;
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE }).catch(() => undefined);
  }
  const lq = (window as Window & { launchQueue?: LaunchQueue }).launchQueue;
  lq?.setConsumer(async (params) => {
    if (!params.files?.length) return;
    const files = await Promise.all(params.files.map((h) => h.getFile()));
    if (alive && files.length) onFiles(files);
  });
  const url = new URL(window.location.href);
  if (url.searchParams.has("shared")) {
    const failed = url.searchParams.get("shared") === "unavailable";
    url.searchParams.delete("shared");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    if (!failed) {
      void takeSharedFiles().then((files) => {
        if (alive && files.length) onFiles(files);
      });
    }
  }
  return () => {
    alive = false;
  };
}
