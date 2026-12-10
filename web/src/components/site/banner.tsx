"use client";
import { Megaphone, X } from "lucide-react";
import { useState } from "react";
import { useConfig } from "@/lib/client/config";

/** Admin-controlled announcement bar (Site settings → Banner). */
export function Banner() {
  const { config } = useConfig();
  const [hidden, setHidden] = useState(false);
  if (!config.banner.enabled || !config.banner.text || hidden) return null;
  const content = (
    <>
      <Megaphone className="h-4 w-4 shrink-0" />
      <span className="truncate">{config.banner.text}</span>
    </>
  );
  return (
    <div className="relative flex items-center justify-center gap-2 bg-accent px-10 py-2 text-sm font-medium text-accent-ink" data-testid="site-banner">
      {config.banner.url ? (
        <a href={config.banner.url} className="flex items-center gap-2 underline-offset-4 hover:underline">
          {content}
        </a>
      ) : (
        <span className="flex items-center gap-2">{content}</span>
      )}
      <button type="button" aria-label="Dismiss" onClick={() => setHidden(true)} className="absolute end-3 rounded-full p-1 hover:bg-white/15">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function MaintenanceNotice() {
  const { config } = useConfig();
  if (!config.maintenance) return null;
  return <div className="bg-warning/15 px-4 py-2 text-center text-sm font-medium text-warning">We&apos;re doing some maintenance — AI features may be unavailable for a little while.</div>;
}
