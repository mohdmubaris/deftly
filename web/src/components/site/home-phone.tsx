"use client";
import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { listLocalFiles, LOCAL_CHANGE_EVENT, type LocalFile } from "@/lib/client/local-store";
import { formatBytes } from "@/lib/utils/format";
import { openCommandPalette } from "./site-header";
import { ToolIcon } from "./tool-icon";

/** Phones: a large search field under the headline. */
export function HomeSearch() {
  return (
    <button type="button" onClick={openCommandPalette} className="mt-5 flex h-12 w-full items-center gap-3 rounded-[18px] border border-line-strong bg-surface px-4 text-start text-[15px] text-ink-2 transition-transform duration-150 active:scale-[0.99] sm:hidden">
      <Search className="h-[18px] w-[18px]" strokeWidth={1.75} /> Search tools
    </button>
  );
}

const JOBS = [
  { href: "/convert/heic-to-jpg", label: "HEIC to JPG" },
  { href: "/how-to/compress-video-for-whatsapp", label: "Video for WhatsApp" },
  { href: "/how-to/sign-a-pdf-online", label: "Sign a PDF" },
  { href: "/convert/jpg-to-pdf", label: "JPG to PDF" },
  { href: "/convert/png-to-svg", label: "PNG to SVG" },
  { href: "/convert/pdf-to-jpg", label: "PDF to JPG" },
];

/** Phones: the latest results kept in this browser, then one-tap jobs. */
export function HomeShortcuts() {
  const [files, setFiles] = useState<LocalFile[]>([]);
  useEffect(() => {
    const load = () =>
      void listLocalFiles()
        .then((f) => setFiles([...f].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8)))
        .catch(() => undefined);
    load();
    window.addEventListener(LOCAL_CHANGE_EVENT, load);
    return () => window.removeEventListener(LOCAL_CHANGE_EVENT, load);
  }, []);
  return (
    <div className="mt-8 space-y-8 sm:hidden">
      {files.length > 0 && (
        <section aria-labelledby="recent-files" data-testid="recent-files">
          <div className="wrap flex items-center justify-between">
            <h2 id="recent-files" className="text-lg font-medium text-ink">Recent files</h2>
            <Link href="/library" className="flex items-center text-sm text-ink-2">
              See all <ChevronRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} />
            </Link>
          </div>
          <ul className="no-scrollbar mt-3 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5">
            {files.map((f) => (
              <li key={f.id} className="w-40 shrink-0 snap-start">
                <Link href="/library" className="block rounded-[20px] border border-line bg-surface p-3.5 transition-transform duration-150 active:scale-[0.98]">
                  <ToolIcon id={f.tool} size="sm" />
                  <span className="mt-3 block truncate text-sm font-medium text-ink">{f.name}</span>
                  <span className="block text-xs text-ink-3">{formatBytes(f.size)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="quick-jobs">
        <h2 id="quick-jobs" className="wrap text-lg font-medium text-ink">Popular jobs</h2>
        <ul className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-5">
          {JOBS.map((j) => (
            <li key={j.href} className="shrink-0">
              <Link href={j.href} className="flex h-11 items-center rounded-[14px] border border-line bg-surface px-4 text-sm font-medium text-ink transition-transform duration-150 active:scale-[0.97]">
                {j.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
