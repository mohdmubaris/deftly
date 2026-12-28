"use client";
import Link from "next/link";
import { NotebookPen } from "lucide-react";
import { toast } from "sonner";
import { haptic } from "@/lib/client/haptics";
import { useEffect, useState } from "react";
import { QuickAdd } from "./notes-board";
import { ReminderEngine } from "./reminder-engine";
import { Sheet } from "./sheet";

/** Event that opens the quick-note sheet from anywhere (e.g. the ⌘K command palette). */
export const QUICK_NOTE_EVENT = "deftly:quick-note";
export const openQuickNote = () => window.dispatchEvent(new Event(QUICK_NOTE_EVENT));

/** Site-wide pieces of Notes & To-do: the quick-note sheet and the reminder engine. */
export function NotesGlobal() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(QUICK_NOTE_EVENT, on);
    return () => window.removeEventListener(QUICK_NOTE_EVENT, on);
  }, []);
  return (
    <>
      <ReminderEngine />
      {/* Quick note, available on every page. Kept small and out of the way; hidden when printing. */}
      <button
        type="button"
        onClick={() => {
          haptic("tick");
          setOpen(true);
        }}
        aria-label="Quick note"
        title="Quick note (also in Ctrl/⌘ K)"
        data-testid="quick-note-fab"
        className="fixed bottom-5 end-5 z-[55] grid h-12 w-12 place-items-center rounded-full border border-line bg-surface text-ink shadow-md transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 print:hidden"
      >
        <NotebookPen className="h-5 w-5" strokeWidth={1.75} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Quick note">
        <h2 className="mb-1 text-lg font-semibold text-ink">Quick note</h2>
        <p className="mb-4 text-sm text-ink-2">
          Saved on this device only.{" "}
          <Link href="/tools/notes?tab=notes" onClick={() => setOpen(false)} className="font-semibold text-accent underline-offset-2 hover:underline">
            See all notes
          </Link>
        </p>
        <QuickAdd compact onAdded={() => (setOpen(false), toast.success("Noted", { description: "Saved on this device." }))} />
      </Sheet>
    </>
  );
}
