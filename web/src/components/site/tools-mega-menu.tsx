"use client";
import { ArrowRight, ChevronDown, Smartphone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { TOOLS } from "@/lib/tools";
import { cn } from "@/lib/utils/cn";
import { Sparkle } from "./ai-badge";
import { TOOL_COLORS, TOOL_ICONS } from "./tool-icon";

const EASE = [0.22, 1, 0.36, 1] as const;
const POPULAR = [
  ["heic-to-jpg", "HEIC to JPG"],
  ["webp-to-jpg", "WebP to JPG"],
  ["jpg-to-pdf", "JPG to PDF"],
  ["pdf-to-jpg", "PDF to JPG"],
  ["png-to-svg", "PNG to SVG"],
  ["avif-to-jpg", "AVIF to JPG"],
] as const;

/** Desktop "Tools" mega menu: every tool with its colour tile, popular conversions and an app card. */
export function ToolsMegaMenu() {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- close on navigation
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const enter = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const leave = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 140);
  };
  const active = pathname.startsWith("/tools") || pathname.startsWith("/convert");

  return (
    <div ref={wrap} onPointerEnter={(e) => e.pointerType === "mouse" && enter()} onPointerLeave={(e) => e.pointerType === "mouse" && leave()}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="tools-mega-menu"
        onClick={(e) => {
          // Hovering already opened it, so a mouse click must not close it again. Touch and keyboard toggle.
          const mouse = (e.nativeEvent as PointerEvent).pointerType === "mouse";
          setOpen((v) => mouse || !v);
        }}
        className={cn("flex items-center gap-1 rounded-[12px] px-3 py-1.5 text-sm transition-colors", active || open ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink")}
        data-testid="tools-menu"
      >
        Tools
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform duration-200", open && "rotate-180")} strokeWidth={1.75} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="tools-mega-menu"
            role="region"
            aria-label="Tools"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden glass rounded-[24px]"
          >
            <div className="grid lg:grid-cols-[1fr_280px]">
              <motion.ul
                className="grid grid-cols-2 gap-1 p-3 xl:grid-cols-4"
                initial="hidden"
                animate="show"
                variants={{ show: { transition: { staggerChildren: reduce ? 0 : 0.03 } } }}
              >
                {TOOLS.map((t) => {
                  const Icon = TOOL_ICONS[t.id];
                  return (
                    <motion.li key={t.id} variants={{ hidden: { opacity: 0, y: reduce ? 0 : 6 }, show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: EASE } } }}>
                      <Link href={`/tools/${t.slug}`} className="group flex h-full gap-3 rounded-[18px] p-3 transition-colors hover:bg-surface-2" data-testid={`mega-${t.id}`}>
                        <span
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] text-white transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:-rotate-6"
                          style={{ background: TOOL_COLORS[t.id] }}
                        >
                          <Icon className="h-5 w-5" strokeWidth={1.75} />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                            {t.name}
                            {t.ai.length > 0 && <Sparkle className="h-3 w-3 text-accent" />}
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-5 text-ink-3">{t.short}</span>
                        </span>
                      </Link>
                    </motion.li>
                  );
                })}
              </motion.ul>

              <div className="hidden border-s border-line p-5 lg:block">
                <p className="text-[13px] text-ink-3">Popular conversions</p>
                <ul className="mt-2 grid grid-cols-2 gap-x-3">
                  {POPULAR.map(([slug, label]) => (
                    <li key={slug}>
                      <Link href={`/convert/${slug}`} className="block py-1.5 text-sm text-ink-2 transition-colors hover:text-ink">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="/download" className="group mt-5 flex items-center gap-3 rounded-[18px] border border-line bg-surface p-3 transition-colors hover:border-line-strong">
                  <span className="relative grid h-12 w-9 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-ink text-paper">
                    <Smartphone className="h-4 w-4" strokeWidth={1.75} />
                    <span className="anim-scan absolute inset-x-0 top-0 h-px bg-accent [--scan-h:46px]" aria-hidden />
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium text-ink">iPhone and Android</span>
                    <span className="block text-[13px] text-ink-3">Scan, convert and get widgets</span>
                  </span>
                  <ArrowRight className="ms-auto h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100" strokeWidth={1.75} />
                </Link>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[13px]">
              <span className="readout">8 tools · files stay on your device</span>
              <Link href="/tools" className="group flex items-center gap-1 text-ink transition-colors hover:text-accent">
                All tools <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100" strokeWidth={1.75} />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
