"use client";
import { useEffect } from "react";
import { LogoMark } from "./logo";


/** Animated launch splash (red → dark-red, logo pops in, sparkle twinkles), ~1s. */
export function Splash() {
  useEffect(() => {
    const html = document.documentElement;
    if (!html.hasAttribute("data-splash")) return;
    const t = setTimeout(() => html.removeAttribute("data-splash"), 1250);
    return () => clearTimeout(t);
  }, []);
  return (
    <div aria-hidden data-testid="splash" className="splash bg-grad fixed inset-0 z-[100] hidden place-items-center">
      <div className="flex flex-col items-center gap-4 [animation:splash-in_0.6s_cubic-bezier(0.2,0.9,0.3,1.3)_both]">
        <LogoMark size={112} animated themed className="rounded-[26px] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.5)] ring-4 ring-white/20" />
        <span className="text-3xl font-extrabold tracking-[-0.04em] text-white">deftly</span>
      </div>
    </div>
  );
}
