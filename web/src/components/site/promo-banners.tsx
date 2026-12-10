"use client";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Promo } from "@/lib/config-schema";
import { useConfig } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";
import { Emoji3D } from "./emoji3d";

const TONE: Record<Promo["tone"], string> = {
  red: "bg-grad text-white",
  dark: "bg-[#0b0b0c] text-white",
  lavender: "bg-[#7b5cff] text-white",
  mint: "bg-[#12a875] text-white",
  peach: "bg-[#ff7a45] text-white",
  sky: "bg-[#2f80ff] text-white",
  butter: "bg-[#ffc531] text-[#2a2100]",
};

/**
 * Promo slider (managed in the dashboard → Site & apps → Promo banners).
 * Desktop: one full-width slide per screen. Phones: swipeable cards. Auto-advances; pauses on hover/touch.
 */
export function PromoBanners({ className }: { className?: string }) {
  const { config } = useConfig();
  const promos = config.promos ?? [];
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  const go = (i: number) => {
    const el = track.current;
    const n = promos.length;
    const child = el?.children[((i % n) + n) % n] as HTMLElement | undefined;
    if (el && child) el.scrollTo({ left: child.offsetLeft - el.offsetLeft - 20, behavior: "smooth" });
  };
  useEffect(() => {
    if (paused || promos.length < 2) return;
    const t = setInterval(() => go(active + 1), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go() only reads refs
  }, [active, paused, promos.length]);

  if (!promos.length) return null;
  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    const w = (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 1;
    setActive(Math.min(promos.length - 1, Math.round(el.scrollLeft / (w + 16))));
  };

  return (
    <section aria-label="Highlights" aria-roledescription="carousel" className={cn("relative", className)} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onTouchStart={() => setPaused(true)}>
      <div ref={track} onScroll={onScroll} className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-5 pb-2 pt-8 [scroll-padding-inline:20px]" data-testid="promo-banners">
        {promos.map((p, i) => (
          <Link
            key={p.id}
            href={p.href}
            data-testid={`promo-${p.id}`}
            className={cn(
              "group relative flex min-h-[168px] w-[86%] shrink-0 snap-start flex-col justify-between overflow-visible rounded-[28px] p-5 shadow-[0_22px_40px_-26px_rgb(0_0_0/0.45)] transition sm:min-h-[300px] sm:w-full sm:p-12",
              TONE[p.tone],
            )}
          >
            <span aria-hidden className="absolute inset-0 overflow-hidden rounded-[28px]">
              <span className="absolute -bottom-10 -end-6 h-40 w-40 rounded-full bg-white/15 blur-xl" />
            </span>
            <div className="relative max-w-[62%] sm:max-w-[55%]">
              <h3 className="text-xl font-extrabold leading-tight tracking-tight sm:text-5xl sm:tracking-[-0.03em]">{p.title}</h3>
              {p.subtitle && <p className="mt-1 text-sm leading-snug opacity-85 sm:mt-3 sm:text-xl">{p.subtitle}</p>}
            </div>
            {p.cta && (
              <span className="relative mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/90 px-3.5 py-1.5 text-sm font-bold text-[#0b0b0c] transition group-hover:gap-2.5 sm:mt-8 sm:px-5 sm:py-2.5 sm:text-base">
                {p.cta} <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
              </span>
            )}
            <Emoji3D name={p.emoji} size={128} motion={i % 2 ? "wiggle" : "bob"} className="absolute -top-7 end-2 h-[118px] w-[118px] sm:end-[8%] sm:top-1/2 sm:h-[240px] sm:w-[240px] sm:-translate-y-1/2" />
          </Link>
        ))}
      </div>
      {promos.length > 1 && (
        <>
          <div className="mt-3 flex justify-center gap-1.5">
            {promos.map((p, i) => (
              <button key={p.id} type="button" aria-label={`Show ${p.title}`} aria-current={i === active} onClick={() => go(i)} className={cn("h-2 rounded-full transition-all duration-300", i === active ? "w-7 bg-accent" : "w-2 bg-line hover:bg-ink-3")} />
            ))}
          </div>
          <button type="button" aria-label="Previous" onClick={() => go(active - 1)} className="glass absolute start-8 top-[calc(50%+4px)] hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-line text-ink sm:grid">
            <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />
          </button>
          <button type="button" aria-label="Next" onClick={() => go(active + 1)} className="glass absolute end-8 top-[calc(50%+4px)] hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-line text-ink sm:grid">
            <ChevronRight className="h-5 w-5 rtl:-scale-x-100" />
          </button>
        </>
      )}
    </section>
  );
}
