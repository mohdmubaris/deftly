"use client";
import { FolderOpen, Frame, House, LayoutGrid, NotebookPen, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { useCallback, useState } from "react";
import { openQuickNote } from "@/components/tools/notes/notes-global";
import { Sheet } from "@/components/tools/notes/sheet";
import { useBoardOptions } from "@/lib/client/config";
import { haptic } from "@/lib/client/haptics";
import { toolById, type ToolId } from "@/lib/tools";
import { cn } from "@/lib/utils/cn";
import { ToolIcon } from "./tool-icon";

const TABS = [
  { href: "/", label: "Home", icon: House, on: (p: string) => p === "/" },
  { href: "/tools", label: "Tools", icon: LayoutGrid, on: (p: string) => /^\/(tools|convert|how-to|for)(\/|$)/.test(p) },
  { href: "/boards", label: "Boards", icon: Frame, on: (p: string) => p.startsWith("/boards") },
  { href: "/account", label: "Profile", icon: UserRound, on: (p: string) => /^\/(account|sign-in|sign-up|forgot-password)(\/|$)/.test(p) },
] as const;

const FILES = { href: "/library", label: "Files", icon: FolderOpen, on: (p: string) => p.startsWith("/library") };

/** What people come to do, in their words. Each opens the tool that does it. */
const JOBS: { tool: ToolId; label: string }[] = [
  { tool: "scanner", label: "Scan a document" },
  { tool: "qr", label: "Scan or make a code" },
  { tool: "converter", label: "Convert a photo" },
  { tool: "compressor", label: "Shrink a file" },
  { tool: "background", label: "Cut out a background" },
  { tool: "pdf-editor", label: "Edit or sign a PDF" },
  { tool: "recorder", label: "Record voice" },
  { tool: "notes", label: "Plan my to-dos" },
];

/** Phones only: the app-style tab bar, with a middle button that starts any job in two taps. */
export function BottomNav() {
  const pathname = usePathname();
  const boards = useBoardOptions().enabled;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const tab = (t0: (typeof TABS)[number]) => {
    // With boards switched off, the tab goes to saved files instead.
    const t = t0.href === "/boards" && !boards ? FILES : t0;
    const on = t.on(pathname);
    const Icon = t.icon;
    return (
      <Link
        key={t.href}
        href={t.href}
        onClick={() => haptic("tick")}
        aria-current={on ? "page" : undefined}
        data-testid={`tab-${t.label.toLowerCase()}`}
        className={cn("relative flex h-full flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] font-medium transition-[color,transform] duration-150 active:scale-95", on ? "text-ink" : "text-ink-2")}
      >
        {on && <motion.span layoutId="tab-pill" transition={{ type: "spring", stiffness: 480, damping: 38 }} className="absolute inset-0 rounded-[20px] bg-accent/12" aria-hidden />}
        <Icon className={cn("relative h-[22px] w-[22px]", on && "text-accent")} strokeWidth={on ? 2 : 1.6} />
        <span className="relative">{t.label}</span>
      </Link>
    );
  };
  return (
    <>
      <nav aria-label="App" data-testid="bottom-nav" className="tabbar pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden print:hidden">
        <div className="glass pointer-events-auto mx-auto flex h-16 max-w-md items-center gap-1 rounded-[26px] p-1.5">
          {TABS.slice(0, 2).map(tab)}
          <button
            type="button"
            aria-label="Start something new"
            aria-haspopup="dialog"
            aria-expanded={open}
            data-testid="tab-new"
            onClick={() => {
              haptic("tick");
              setOpen(true);
            }}
            className="mx-1 grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[20px] bg-accent text-accent-ink transition-transform duration-150 active:scale-95"
          >
            <Plus className="h-6 w-6" strokeWidth={2} />
          </button>
          {TABS.slice(2).map(tab)}
        </div>
      </nav>
      <Sheet open={open} onClose={close} title="Start something new">
        <h2 className="text-lg font-semibold text-ink">What do you need?</h2>
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {JOBS.map((j) => (
            <li key={j.tool}>
              <Link href={`/tools/${toolById(j.tool).slug}`} onClick={close} className="flex h-full items-center gap-3 rounded-[18px] border border-line bg-surface p-3 text-sm font-medium leading-5 text-ink transition-transform duration-150 active:scale-[0.97]">
                <ToolIcon id={j.tool} size="md" /> {j.label}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/library" onClick={close} className="mt-2 flex h-14 w-full items-center gap-3 rounded-[18px] border border-line bg-surface px-3 text-sm font-medium text-ink transition-transform duration-150 active:scale-[0.98]">
          <span className="grid h-9 w-9 place-items-center rounded-[12px] bg-surface-2">
            <FolderOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </span>
          Open my files
        </Link>
        <button
          type="button"
          onClick={() => {
            close();
            openQuickNote();
          }}
          className="mt-2 flex h-14 w-full items-center gap-3 rounded-[18px] border border-line bg-surface px-3 text-sm font-medium text-ink transition-transform duration-150 active:scale-[0.98]"
        >
          <span className="grid h-9 w-9 place-items-center rounded-[12px] bg-surface-2">
            <NotebookPen className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </span>
          Write a quick note
        </button>
      </Sheet>
    </>
  );
}
