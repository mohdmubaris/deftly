"use client";
import { Monitor } from "lucide-react";
import { useConfig } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";

function AppleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M16.37 1.43c0 1.14-.42 2.2-1.12 2.98-.84.93-2.2 1.65-3.3 1.56-.14-1.1.41-2.27 1.1-3.03.78-.86 2.1-1.5 3.32-1.51ZM20.5 17.1c-.58 1.33-.86 1.92-1.6 3.1-1.04 1.64-2.5 3.68-4.3 3.7-1.6.01-2.02-1.05-4.2-1.03-2.18.01-2.63 1.05-4.24 1.03-1.8-.02-3.18-1.86-4.22-3.5C-.98 15.84-.68 10.5 1.96 8.04c.94-.88 2.42-1.48 3.83-1.5 1.6-.03 2.6 1.06 3.93 1.06 1.28 0 2.07-1.06 3.92-1.06 1.4 0 2.88.76 3.94 2.08-3.46 1.9-2.9 6.84.92 8.48Z" />
    </svg>
  );
}
function PlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M4.2 2.1c-.3.2-.5.6-.5 1.1v17.6c0 .5.2.9.5 1.1L14 12 4.2 2.1Zm11 11.1-2.3-2.3-7.4 7.5c.3.1.7.1 1-.1l8.7-5.1Zm0-2.4L6.5 5.7c-.3-.2-.7-.2-1-.1l7.4 7.5 2.3-2.3Zm1.3.7L19.4 13c.9-.5.9-1.4 0-1.9l-2.9-1.6L14 12l2.5-.5Z" />
    </svg>
  );
}

function Badge({ href, top, bottom, icon, testId }: { href: string | null; top: string; bottom: string; icon: React.ReactNode; testId: string }) {
  const inner = (
    <>
      {icon}
      <span className="text-start leading-tight">
        <span className="block text-[11px] opacity-70">{top}</span>
        <span className="block text-[15px] font-medium">{bottom}</span>
      </span>
    </>
  );
  const cls = "inline-flex h-12 items-center gap-2.5 rounded-[10px] bg-ink px-4 text-paper transition-opacity duration-150 hover:opacity-90";
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls} data-testid={testId}>
      {inner}
    </a>
  ) : (
    <span className={cn(cls, "cursor-default")} title="Launching soon" data-testid={testId}>
      {inner}
    </span>
  );
}

export function StoreBadges({ className, showPc = true }: { className?: string; showPc?: boolean }) {
  const { config } = useConfig();
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <Badge href={config.links.appStore} top={config.links.appStore ? "Download on the" : "Coming soon to the"} bottom="App Store" icon={<AppleGlyph />} testId="badge-appstore" />
      <Badge href={config.links.playStore} top={config.links.playStore ? "Get it on" : "Coming soon to"} bottom="Google Play" icon={<PlayGlyph />} testId="badge-play" />
      {showPc && config.pcComingSoon && <PcSoonBadge />}
    </div>
  );
}

export function PcSoonBadge({ className }: { className?: string }) {
  return (
    <span data-testid="badge-pc" className={cn("inline-flex h-12 items-center gap-2.5 rounded-[10px] border border-line-strong px-4 text-ink", className)}>
      <Monitor className="h-5 w-5 opacity-70" strokeWidth={1.5} />
      <span className="text-start leading-tight">
        <span className="block text-[11px] opacity-70">Launching soon</span>
        <span className="block text-[15px] font-medium">Windows and Mac</span>
      </span>
    </span>
  );
}
