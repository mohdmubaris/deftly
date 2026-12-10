"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { track, trackPageview } from "@/lib/client/analytics";
import { TOOLS } from "@/lib/tools";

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
  return null;
}
