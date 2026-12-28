import type { EmojiName } from "@/lib/emoji";

/**
 * Blog content lives in this folder as typed TS files (one per post) so it is versioned with the code,
 * type-checked and statically rendered. Bodies use the small Markdown subset in `src/lib/markdown.ts`
 * (no raw HTML). Strings are English today; keep copy in these files (not in components) so a
 * translated set can be added later per locale.
 */
export const BLOG_CATEGORIES = {
  images: { label: "Images & photos", emoji: "camera" },
  pdf: { label: "PDFs & documents", emoji: "page" },
  video: { label: "Video & sharing", emoji: "clamp" },
  qr: { label: "QR & barcodes", emoji: "phone" },
  productivity: { label: "Notes & productivity", emoji: "mic" },
  privacy: { label: "Privacy & safety", emoji: "lock" },
} as const satisfies Record<string, { label: string; emoji: EmojiName }>;

export type BlogCategory = keyof typeof BLOG_CATEGORIES;

export interface BlogPost {
  /** URL slug: lowercase words joined by hyphens. */
  slug: string;
  /** Page title (also the H1). Aim for 45–65 characters. */
  title: string;
  /** Meta description, 120–160 characters, unique. */
  description: string;
  category: BlogCategory;
  /** 3–6 lowercase tags. */
  tags: string[];
  /** ISO date (YYYY-MM-DD). */
  published: string;
  updated?: string;
  /** Emoji key kept for the drawn fallback tile (not rendered as an image). */
  emoji: EmojiName;
  /** Optional cover image path, e.g. "/blog/<slug>.webp" (files live in public/blog/). The drawn tile is used when missing. */
  cover?: string;
  /** Tool slugs (see src/lib/tools.ts) this post is about — first one is the main call to action. */
  tools: string[];
  /** Markdown subset body (no H1 — the title is the H1). */
  body: string;
  /** Optional FAQ shown under the post (also emitted as FAQPage JSON-LD). */
  faq?: { q: string; a: string }[];
}
