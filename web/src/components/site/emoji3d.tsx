import { EMOJI_ICONS } from "@/lib/emoji-icons";
import type { EmojiName } from "@/lib/emoji";
import { cn } from "@/lib/utils/cn";

/**
 * Design v3: the former 3D emoji is now a flat icon tile (neutral surface, hairline, line icon).
 * `motion` is accepted for compatibility and ignored — nothing loops.
 */
export function Emoji3D({ name, size = 64, className }: { name: EmojiName; size?: number; className?: string; motion?: "bob" | "wiggle" | "twinkle" }) {
  const Icon = EMOJI_ICONS[name];
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none inline-grid shrink-0 select-none place-items-center rounded-[22%] bg-accent-tint text-accent", className)}
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: Math.round(size * 0.42), height: Math.round(size * 0.42) }} strokeWidth={1.75} />
    </span>
  );
}
