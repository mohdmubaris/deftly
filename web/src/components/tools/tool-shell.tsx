import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Aurora } from "@/components/site/aurora";
import { ToolIcon } from "@/components/site/tool-icon";
import { toolById, type ToolId } from "@/lib/tools";

/** Standard layout for every tool page: back link, icon, title, description, then the tool. */
export function ToolShell({ id, children }: { id: ToolId; children: ReactNode }) {
  const tool = toolById(id);
  return (
    <div className="relative">
      <Aurora className="h-[420px] opacity-60" />
      <div className="mx-auto max-w-5xl px-5 pb-10 pt-8">
        <Link href="/tools" className="inline-flex items-center gap-1 text-sm font-medium text-ink-2 hover:text-ink">
          <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" /> All tools
        </Link>
        <div className="mt-5 flex animate-rise items-start gap-4">
          <ToolIcon id={tool.id} size="lg" />
          <div>
            <h1 className="text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-4xl">{tool.name}</h1>
            <p className="mt-1.5 max-w-2xl text-pretty text-ink-2 sm:text-lg">{tool.description}</p>
          </div>
        </div>
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
