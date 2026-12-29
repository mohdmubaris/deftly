"use client";
import { X } from "lucide-react";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Bottom sheet on phones, centred dialog on larger screens. Escape / backdrop closes it. */
export function Sheet({ open, onClose, title, children, className, style }: { open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string; style?: CSSProperties }) {
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => (panel.current?.querySelector<HTMLElement>("[data-autofocus], input, textarea") ?? panel.current)?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
      // Back to where they were, unless closing it already put them somewhere new.
      const now = document.activeElement;
      if (!now || now === document.body || now.closest('[aria-modal="true"]')) prev?.focus?.();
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
            tabIndex={-1}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.8 }}
            onDragEnd={(_, i) => (i.offset.y > 90 || i.velocity.y > 500) && onClose()}
            initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.98 }}
            animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            onMouseDown={(e) => e.stopPropagation()}
            style={style}
            className={cn("relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] glass p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:max-w-lg sm:rounded-[28px] sm:p-6", className)}
          >
            {/* Phones: pull the handle down to close */}
            <div aria-hidden onPointerDown={(e) => drag.start(e)} className="-mt-3 mb-1 grid h-6 touch-none cursor-grab place-items-center sm:hidden">
              <span className="h-1 w-10 rounded-full bg-line-strong" />
            </div>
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
