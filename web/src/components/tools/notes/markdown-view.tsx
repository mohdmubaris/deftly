"use client";
import { Check } from "lucide-react";
import { Fragment, useMemo, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { parseMarkdownLite, type Inline } from "./markdown-lite";

function renderInline(nodes: Inline[]): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text":
        return <Fragment key={i}>{n.v}</Fragment>;
      case "b":
        return <strong key={i}>{renderInline(n.c)}</strong>;
      case "i":
        return <em key={i}>{renderInline(n.c)}</em>;
      case "code":
        return (
          <code key={i} className="rounded bg-black/5 px-1 py-0.5 font-mono text-[0.9em] dark:bg-white/10">
            {n.v}
          </code>
        );
      case "a":
        return (
          <a key={i} href={n.href} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-accent underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
            {renderInline(n.c)}
          </a>
        );
    }
  });
}

/** Safe renderer for markdown-lite: builds React elements, never injects HTML. */
export function MarkdownView({ source, className, onToggleTask, clamp }: { source: string; className?: string; onToggleTask?: (line: number) => void; clamp?: boolean }) {
  const blocks = useMemo(() => parseMarkdownLite(source), [source]);
  return (
    <div className={cn("space-y-1.5 break-words text-[15px] leading-relaxed", clamp && "line-clamp-[12]", className)}>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p":
            return (
              <p key={i} className="whitespace-pre-line">
                {renderInline(b.c)}
              </p>
            );
          case "h":
            return (
              <p key={i} className={cn("font-semibold tracking-tight", b.level === 1 ? "text-lg" : "text-base")}>
                {renderInline(b.c)}
              </p>
            );
          case "ul":
            return (
              <ul key={i} className="list-disc space-y-0.5 ps-5">
                {b.items.map((it, j) => (
                  <li key={j}>{renderInline(it)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={i} className="list-decimal space-y-0.5 ps-5">
                {b.items.map((it, j) => (
                  <li key={j}>{renderInline(it)}</li>
                ))}
              </ol>
            );
          case "task":
            return (
              <button
                key={i}
                type="button"
                disabled={!onToggleTask}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleTask?.(b.line);
                }}
                className="flex w-full items-start gap-2 text-start disabled:cursor-default"
              >
                <span className={cn("mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-[6px] border", b.done ? "border-accent bg-accent text-accent-ink" : "border-ink-3")}>{b.done && <Check className="h-3 w-3" />}</span>
                <span className={cn(b.done && "text-ink-3 line-through")}>{renderInline(b.c)}</span>
              </button>
            );
        }
      })}
    </div>
  );
}
