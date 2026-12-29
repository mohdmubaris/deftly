"use client";
import { useEffect, useState } from "react";
import type { BoardsDb } from "@/lib/client/boards-db";
import type { DriveSync } from "@/lib/client/boards-drive";
import type { FileRef as Ref } from "@/lib/boards/model";

const urls = new Map<string, string>();

/** A picture's address on this device. Fetches it from the person's Drive when it was added on another device. */
export function useFileUrl(db: BoardsDb, drive: DriveSync | null, file: Ref | undefined): { url: string | null; missing: boolean } {
  const id = file?.id;
  const d = file?.d;
  const [state, setState] = useState<{ id?: string; url: string | null; missing: boolean }>({ id, url: (id && urls.get(id)) || null, missing: false });
  useEffect(() => {
    if (!file || urls.has(file.id)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- shows the already loaded picture
      if (file) setState({ id: file.id, url: urls.get(file.id)!, missing: false });
      return;
    }
    let live = true;
    void (async () => {
      const f = (await db.file(file.id).catch(() => undefined)) ?? (await drive?.fetchFile(file).catch(() => null));
      if (f && !urls.has(file.id)) urls.set(file.id, URL.createObjectURL(f.preview ?? f.blob));
      if (live) setState({ id: file.id, url: urls.get(file.id) ?? null, missing: !f });
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a file never changes once added
  }, [id, db, drive]);
  if (state.id !== id) return { url: null, missing: false };
  // On a shared board the picture comes straight from the Drive of whoever added it.
  return state.missing && d ? { url: `https://drive.google.com/thumbnail?id=${encodeURIComponent(d)}&sz=w1600`, missing: false } : state;
}

export function saveBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
/** Safe to show in a browser tab. Anything else (web pages, SVG) is only ever downloaded, so it can't run on our address. */
const VIEWABLE = /^(image\/(png|jpeg|webp|gif|avif)|application\/pdf|video\/(mp4|webm|quicktime)|audio\/)/;
export async function openFile(db: BoardsDb, drive: DriveSync | null, file: Ref): Promise<boolean> {
  const f = (await db.file(file.id)) ?? (await drive?.fetchFile(file)) ?? null;
  if (!f && file.d) return !!window.open(`https://drive.google.com/file/d/${encodeURIComponent(file.d)}/view`, "_blank", "noopener,noreferrer") || true;
  if (!f) return false;
  if (VIEWABLE.test(file.type)) {
    const u = URL.createObjectURL(f.blob.slice(0, f.blob.size, file.type));
    if (!window.open(u, "_blank", "noopener")) saveBlob(f.blob, file.name);
    window.setTimeout(() => URL.revokeObjectURL(u), 120_000);
  } else saveBlob(f.blob, file.name);
  return true;
}
