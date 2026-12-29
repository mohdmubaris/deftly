"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { track, trackPageview } from "@/lib/client/analytics";
import { TOOLS } from "@/lib/tools";

const STILL_HERE_MS = 10 * 60_000;

/** Mounted once in the site layout: anonymous pageviews + tool opens (cookieless; GPC/DNT respected). */
export function AnalyticsTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    trackPageview(pathname);
    const m = /^\/tools\/([^/]+)/.exec(pathname);
    const tool = m && TOOLS.find((t) => t.slug === m[1]);
    if (tool) track("tool_open", { tool: tool.id });
  }, [pathname]);
  // Someone reading one page for a while still counts as a visitor right now.
  useEffect(() => {
    let active = Date.now();
    const onActive = () => void (active = Date.now());
    const events = ["pointerdown", "pointermove", "scroll", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, onActive, { passive: true }));
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - active < STILL_HERE_MS) track("ping");
    }, 60_000);
    return () => {
      window.clearInterval(id);
      events.forEach((e) => window.removeEventListener(e, onActive));
    };
  }, []);
  return null;
}
