"use client";
import { useEffect } from "react";
import { LogoMark } from "./logo";

/** Launch splash: the flat mark on the page colour, then a short fade (~0.9s total). */
export function Splash() {
  useEffect(() => {
    const html = document.documentElement;
    if (!html.hasAttribute("data-splash")) return;
    const t = setTimeout(() => html.removeAttribute("data-splash"), 950);
    return () => clearTimeout(t);
  }, []);
  return (
    <div aria-hidden data-testid="splash" className="splash fixed inset-0 z-[100] hidden place-items-center bg-paper">
      <div className="flex items-center gap-3 [animation:splash-in_0.35s_cubic-bezier(0.22,1,0.36,1)_both]">
        <LogoMark size={44} animated />
        <span className="text-[26px] font-semibold tracking-[-0.02em] text-ink">snapdeft</span>
      </div>
    </div>
  );
}
