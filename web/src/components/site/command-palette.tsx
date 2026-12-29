"use client";
import { ArrowRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NotesGlobal, openQuickNote } from "@/components/tools/notes/notes-global";
import { LEGAL_PAGES } from "@/lib/legal";
import { TOOLS } from "@/lib/tools";
import { ToolIcon } from "./tool-icon";

const QUICK_NOTE_HREF = "#quick-note";
const PAGES = [
  { label: "Quick note", href: QUICK_NOTE_HREF, keywords: "note jot write memo quick add sticky remember todo" },
  { label: "Boards", href: "/boards", keywords: "canvas board whiteboard notion milanote group client project plan moodboard space" },
  { label: "My files in this browser", href: "/library", keywords: "library history saved local" },
  { label: "Account & appearance", href: "/account", keywords: "theme dark light colour profile settings" },
  { label: "Get the iPhone & Android app", href: "/download", keywords: "ios android app store play pc" },
  ...LEGAL_PAGES.map((p) => ({ label: p.label, href: p.href as string, keywords: "legal policy terms privacy refund cancel payment billing contact license" })),
];

/** Extra words people type when looking for a tool. */
const KEYWORDS: Record<string, string> = {
  scanner: "pdf scan document camera ocr text arabic sign signature merge combine compress chat ask form fill",
  qr: "qr barcode code wifi wi-fi password share price product scan generate create history contact vcard",
  background: "background remove cutout transparent png product photo shot ai edit",
  compressor: "compress shrink reduce size video mp4 whatsapp 16mb email file zip batch",
  recorder: "voice record audio meeting lecture transcribe transcript speaker summary notes action items",
  converter: "convert image heic jpg jpeg png webp resize passport instagram story whatsapp dp",
  notes: "notes note todo to-do task list reminder alarm checklist voice plan",
};
/** Lower-case and drop punctuation so "wi-fi" matches "wifi". */
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, "");

/** ⌘K / Ctrl+K universal search across tools, features and pages. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQ("");
        setActive(0);
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const onOpen = () => {
      setQ("");
      setActive(0);
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("snapdeft:command", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("snapdeft:command", onOpen);
    };
  }, []);
  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 30);
  }, [open]);

  const results = useMemo(() => {
    const s = norm(q.trim());
    const tools = TOOLS.map((t) => ({ kind: "tool" as const, label: t.name, sub: t.short, href: `/tools/${t.slug}`, tool: t, hay: norm(`${t.name} ${t.short} ${t.highlights.join(" ")} ${t.description} ${KEYWORDS[t.id] ?? ""}`) }));
    const pages = PAGES.map((p) => ({ kind: "page" as const, label: p.label, sub: "", href: p.href, tool: null, hay: norm(`${p.label} ${p.keywords}`) }));
    const all = [...tools, ...pages];
    return s ? all.filter((r) => s.split(/\s+/).every((w) => r.hay.includes(w))) : all;
  }, [q]);

  const go = (href: string) => {
    setOpen(false);
    if (href === QUICK_NOTE_HREF) return openQuickNote();
    router.push(href);
  };

  return (
    <>
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/30 px-4 pt-[12vh] backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={() => setOpen(false)}>
          <motion.div
            role="dialog"
            aria-label="Search"
            initial={{ y: -12, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 450, damping: 34 }}
            className="glass w-full max-w-xl overflow-hidden rounded-[28px]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-5">
              <Search className="h-5 w-5 text-ink-3" />
              <input
                ref={input}
                value={q}
                onChange={(e) => (setQ(e.target.value), setActive(0))}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, results.length - 1));
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  }
                  if (e.key === "Enter" && results[active]) go(results[active].href);
                }}
                placeholder="Search tools and pages"
                className="h-16 min-w-0 flex-1 bg-transparent text-lg text-ink placeholder:text-ink-3"
                aria-label="Search tools and pages"
              />
            </div>
            <ul className="slim-scroll mb-3 me-1.5 max-h-[50vh] overflow-y-auto overscroll-contain px-2 pt-2">
              {results.length === 0 && <li className="px-4 py-8 text-center text-ink-2">No matches. Try another word.</li>}
              {results.map((r, i) => (
                <li key={r.href}>
                  <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(r.href)} className={`flex w-full items-center gap-3 rounded-[18px] px-3 py-2.5 text-start ${i === active ? "bg-accent/10" : ""}`}>
                    {r.tool ? <ToolIcon id={r.tool.id} hue={r.tool.hue} size="sm" /> : <span className="grid h-9 w-9 place-items-center rounded-[14px] bg-surface-2 text-ink-2"><ArrowRight className="h-4 w-4" /></span>}
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{r.label}</span>
                      {r.sub && <span className="block truncate text-sm text-ink-2">{r.sub}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
    <NotesGlobal />
    </>
  );
}
