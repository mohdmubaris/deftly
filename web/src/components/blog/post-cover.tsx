import { TOOL_COLORS, TOOL_ICONS } from "@/components/site/tool-icon";
import { COVER_LINES } from "@/content/blog/cover-lines";
import type { BlogPost } from "@/content/blog/types";
import { toolBySlug } from "@/lib/tools";
import { cn } from "@/lib/utils/cn";

/** Drawn cover: the tool's colour, its icon, and what the post turns into what. */
export function PostCover({ post, size = "md", className }: { post: BlogPost; size?: "md" | "lg"; className?: string }) {
  const id = toolBySlug(post.tools[0])?.id ?? "converter";
  const Icon = TOOL_ICONS[id];
  const [from, to] = COVER_LINES[post.slug] ?? [post.tags[0], post.tags[1] ?? ""];
  const lg = size === "lg";
  return (
    <div aria-hidden className={cn("relative flex flex-col justify-end overflow-hidden text-white", lg ? "min-h-[260px] p-7 sm:min-h-[340px] sm:p-10" : "aspect-[16/9] p-5", className)} style={{ background: TOOL_COLORS[id] }}>
      <Icon className={cn("absolute text-white/15", lg ? "-end-8 -top-10 h-72 w-72" : "-end-5 -top-6 h-36 w-36")} strokeWidth={1} />
      <p className={cn("relative font-mono text-white/75 line-through decoration-white/40", lg ? "text-sm sm:text-base" : "text-xs")}>{from}</p>
      <p className={cn("relative mt-1 font-mono text-white", lg ? "text-xl sm:text-3xl" : "text-[17px] leading-6")}>
        <span className="me-2 inline-block rtl:-scale-x-100">→</span>
        {to}
      </p>
    </div>
  );
}
