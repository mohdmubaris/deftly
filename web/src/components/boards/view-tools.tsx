"use client";
import { Check, ChevronDown, LayoutGrid, Plus, Users } from "lucide-react";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useDismiss } from "@/components/site/use-dismiss";
import { useTheme } from "@/lib/client/theme";
import { cn } from "@/lib/utils/cn";

const subscribe = (cb: () => void) => {
  document.addEventListener("fullscreenchange", cb);
  return () => document.removeEventListener("fullscreenchange", cb);
};
/** Full screen, where the browser has it (iPhones don't). */
export function useFullScreen() {
  const on = useSyncExternalStore(subscribe, () => !!document.fullscreenElement, () => false);
  const available = useSyncExternalStore(subscribe, () => document.fullscreenEnabled === true, () => false);
  const toggle = useCallback(() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" })).catch(() => undefined), []);
  return { on, available, toggle };
}
/** Switches between light and dark in one tap. */
export function useLightDark() {
  const { setMode } = useTheme();
  return useCallback(() => setMode(document.documentElement.classList.contains("dark") ? "light" : "dark"), [setMode]);
}

export type BoardLink = { id: string; name: string; shared: boolean };
/** Jump to another board without going back first. */
export function BoardSwitcher({ boards, current, onPick, onNew, onAll }: { boards: BoardLink[]; current: string; onPick: (id: string) => void; onNew: () => void; onAll: () => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, ref, close);
  const list = boards.filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()));
  const row = "flex h-11 w-full items-center gap-2.5 rounded-[12px] px-3 text-start text-[15px] text-ink hover:bg-surface-2";
  return (
    <div ref={ref} className="shrink-0">
      <button type="button" aria-label="Switch board" title="Switch board" aria-expanded={open} data-testid="switch-board" onClick={() => (setQ(""), setOpen(!open))} className="grid h-10 w-9 place-items-center rounded-[12px] text-ink-2 hover:bg-surface-2 hover:text-ink">
        <ChevronDown className={cn("h-[18px] w-[18px] transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div role="dialog" aria-label="Your boards" className="absolute start-3 top-full z-10 w-72 border border-line bg-surface shadow-[0_16px_40px_rgb(0_0_0/0.16)] max-w-[calc(100vw-1.5rem)] rounded-[20px] p-2">
          {boards.length > 8 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a board" placeholder="Find a board" className="mb-1 h-11 w-full rounded-[12px] border border-line bg-surface px-3 text-base text-ink outline-none focus:border-accent" />}
          <ul className="max-h-[min(50dvh,22rem)] overflow-y-auto overscroll-contain">
            {list.map((b) => (
              <li key={b.id}>
                <button type="button" data-testid="switch-to" aria-current={b.id === current || undefined} onClick={() => (close(), b.id !== current && onPick(b.id))} className={row}>
                  <span dir="auto" className="min-w-0 flex-1 truncate">{b.name || "Untitled"}</span>
                  {b.shared && <Users className="h-4 w-4 shrink-0 text-ink-3" aria-label="Shared" />}
                  {b.id === current && <Check className="h-4 w-4 shrink-0 text-accent" />}
                </button>
              </li>
            ))}
            {!list.length && <li className="px-3 py-2.5 text-sm text-ink-2">Nothing found</li>}
          </ul>
          <div className="mt-1 border-t border-line pt-1">
            <button type="button" onClick={() => (close(), onNew())} className={row}><Plus className="h-4 w-4 text-accent" /> New board</button>
            <button type="button" onClick={() => (close(), onAll())} className={row}><LayoutGrid className="h-4 w-4 text-ink-2" /> All boards</button>
          </div>
        </div>
      )}
    </div>
  );
}
