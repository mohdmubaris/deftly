"use client";
import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Bottom sheet on phones, centred dialog on larger screens. Escape / backdrop closes it. */
export function Sheet({ open, onClose, title, children, className, style }: { open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string; style?: CSSProperties }) {
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => panel.current?.querySelector<HTMLElement>("[data-autofocus], input, textarea")?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[65] flex items-end justify-center bg-black/35 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.98 }}
            animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            onMouseDown={(e) => e.stopPropagation()}
            style={style}
            className={cn("relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[20px] border border-line bg-surface p-5 shadow-lg sm:max-w-lg sm:rounded-[20px] sm:p-6", className)}
          >
            <button type="button" onClick={onClose} aria-label="Close" className="absolute end-4 top-4 grid h-9 w-9 place-items-center rounded-full text-ink-2 hover:bg-black/5 dark:hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
