"use client";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Promo } from "@/lib/config-schema";
import { useConfig } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";
import { BannerArt } from "./banner-art";

/**
 * v3 tones are quiet: "red" is the accent fill, "dark" is ink; the former pastel tones render as a
 * plain surface card. The art inside each banner carries the detail.
 */
const TONE: Record<Promo["tone"], string> = {
  red: "bg-accent text-accent-ink",
  dark: "bg-ink text-paper",
  lavender: "bg-surface text-ink border border-line",
  mint: "bg-surface text-ink border border-line",
  peach: "bg-surface text-ink border border-line",
  sky: "bg-surface text-ink border border-line",
  butter: "bg-surface text-ink border border-line",
};
const inverted = (t: Promo["tone"]) => t === "red" || t === "dark";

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
    if (el && child) el.scrollTo({ left: child.offsetLeft - el.offsetLeft - parseFloat(getComputedStyle(el).paddingInlineStart), behavior: "smooth" });
  };
  useEffect(() => {
    if (paused || promos.length < 2) return;
    const t = setInterval(() => go(active + 1), 6000);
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
      <div ref={track} onScroll={onScroll} className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-5 [scroll-padding-inline:20px] sm:mx-8 sm:gap-4 sm:rounded-[28px] sm:px-0 sm:[scroll-padding-inline:0px] lg:mx-[5vw]" data-testid="promo-banners">
        {promos.map((p) => (
          <Link
            key={p.id}
            href={p.href}
            data-testid={`promo-${p.id}`}
            className={cn(
              "group grid w-[86%] shrink-0 snap-start gap-6 overflow-hidden rounded-[28px] p-6 sm:w-full sm:grid-cols-[1fr_auto] sm:items-center sm:gap-10 sm:p-12",
              TONE[p.tone],
            )}
          >
            <div className="max-w-xl">
              <h3 className="text-[22px] font-medium leading-tight tracking-[-0.02em] sm:text-[36px] sm:leading-[1.1]">{p.title}</h3>
              {p.subtitle && <p className="mt-2 text-[15px] leading-6 opacity-75 sm:mt-3 sm:text-lg sm:leading-7">{p.subtitle}</p>}
              {p.cta && (
                <span className={cn("mt-6 inline-flex h-10 items-center gap-1.5 rounded-[14px] px-4 text-sm font-medium transition-opacity group-hover:opacity-90", inverted(p.tone) ? "bg-white text-[#1c1a17]" : "bg-ink text-paper")}>
                  {p.cta} <ArrowRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.75} />
                </span>
              )}
            </div>
            <div className="hidden w-[300px] sm:block">
              <BannerArt emoji={p.emoji} inverted={inverted(p.tone)} />
            </div>
          </Link>
        ))}
      </div>
      {promos.length > 1 && (
        <>
          <div className="mt-4 flex items-center justify-center gap-1.5 sm:justify-end sm:pe-8 lg:pe-[5vw]">
            {promos.map((p, i) => (
              <button key={p.id} type="button" aria-label={`Show ${p.title}`} aria-current={i === active} onClick={() => go(i)} className={cn("h-1.5 w-6 rounded-full transition-colors duration-150", i === active ? "bg-ink" : "bg-line-strong hover:bg-ink-3")} />
            ))}
          </div>
          <button type="button" aria-label="Previous" onClick={() => go(active - 1)} className="absolute bottom-0 start-8 lg:start-[5vw] hidden h-7 w-7 place-items-center rounded-[12px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink sm:grid">
            <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.5} />
          </button>
          <button type="button" aria-label="Next" onClick={() => go(active + 1)} className="absolute bottom-0 start-16 lg:start-[calc(5vw+32px)] hidden h-7 w-7 place-items-center rounded-[12px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink sm:grid">
            <ChevronRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.5} />
          </button>
        </>
      )}
    </section>
  );
}
