import { emojiUrl, type EmojiName } from "@/lib/emoji";
import { cn } from "@/lib/utils/cn";

/** A decorative 3D emoji (Fluent Emoji). Pass `motion` for a looping bob / wiggle. */
export function Emoji3D({ name, size = 64, className, motion }: { name: EmojiName; size?: number; className?: string; motion?: "bob" | "wiggle" | "twinkle" }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static decorative art from a CDN; next/image adds nothing here
    <img
      src={emojiUrl(name)}
      alt=""
      aria-hidden
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={cn(
        "pointer-events-none select-none drop-shadow-[0_14px_18px_rgb(0_0_0/0.18)]",
        motion === "bob" && "animate-bob",
        motion === "wiggle" && "animate-wiggle",
        motion === "twinkle" && "animate-twinkle",
        className,
      )}
    />
  );
}
