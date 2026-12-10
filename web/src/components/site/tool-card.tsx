import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ToolMeta } from "@/lib/tools";
import { cn } from "@/lib/utils/cn";
import { Sparkle } from "./ai-badge";
import { Emoji3D } from "./emoji3d";

/** Pastel tool card: big 3D emoji spilling over the corner, title bottom-left. Two per row on phones. */
export function ToolCard({ tool, index = 0 }: { tool: ToolMeta; index?: number }) {
  const hasAi = tool.ai.length > 0;
  return (
    <Link
      href={`/tools/${tool.slug}`}
      data-testid={`tool-card-${tool.id}`}
      className="group relative flex min-h-[184px] animate-rise flex-col overflow-hidden rounded-[28px] p-4 text-p-ink ring-1 ring-black/5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_26px_50px_-26px_rgb(0_0_0/0.35)] sm:min-h-[260px] sm:p-6 dark:ring-white/5"
      style={{ animationDelay: `${index * 70}ms`, background: `var(--p-${tool.id})` }}
    >
      <span aria-hidden className="absolute -end-10 -top-10 h-40 w-40 rounded-full bg-white/40 blur-2xl dark:bg-white/5" />
      <Emoji3D
        name={tool.emoji}
        size={120}
        motion="bob"
        className="absolute -end-3 -top-2 h-[84px] w-[84px] transition-transform duration-500 group-hover:scale-110 sm:-end-2 sm:top-0 sm:h-[124px] sm:w-[124px]"
      />
      {hasAi && (
        <span className="bg-grad relative inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white sm:text-[11px]">
          <Sparkle className="h-3 w-3 animate-twinkle" /> AI inside
        </span>
      )}
      <div className="relative mt-auto">
        <h3 className="text-[17px] font-extrabold leading-tight tracking-tight sm:text-2xl">{tool.name}</h3>
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug opacity-75 sm:text-[15px]">{tool.short}</p>
        <ul className="mt-3 hidden flex-wrap gap-1.5 sm:flex">
          {tool.highlights.slice(0, 4).map((h) => {
            const ai = tool.ai.includes(h);
            return (
              <li key={h} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold", ai ? "bg-grad text-white" : "bg-white/60 dark:bg-white/10")}>
                {ai && <Sparkle className="h-3 w-3" />}
                {h}
              </li>
            );
          })}
        </ul>
      </div>
      <ArrowUpRight className="absolute bottom-4 end-4 h-5 w-5 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-70 sm:bottom-6 sm:end-6 rtl:-scale-x-100" />
    </Link>
  );
}
