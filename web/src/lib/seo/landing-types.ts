import type { EmojiName } from "@/lib/emoji";

export interface Faq {
  q: string;
  a: string;
}

/** A file-format conversion landing page at /convert/[slug]. */
export interface ConvertPair {
  /** e.g. "heic-to-jpg" */
  slug: string;
  /** Display labels, e.g. "HEIC" and "JPG". */
  from: string;
  to: string;
  /** Tool slug the CTA opens (see src/lib/tools.ts), e.g. "image-converter". */
  tool: string;
  /** Optional query string appended to the tool URL, e.g. "?to=jpg". */
  toolQuery?: string;
  /** <title>, unique, ≤ 60 characters (the site name is appended automatically). */
  title: string;
  /** Meta description, unique, 120–160 characters. */
  description: string;
  h1: string;
  /** 2–3 sentence intro paragraph (Markdown inline allowed). */
  intro: string;
  /** 3–4 concrete reasons people do this conversion. */
  why: string[];
  /** 3–5 short steps using the Snapdeft tool. */
  steps: string[];
  /** One short paragraph about each format. */
  about: { from: string; to: string };
  /** 2–4 practical tips (quality settings, pitfalls). */
  tips: string[];
  /** 3–4 FAQs specific to this pair. */
  faqs: Faq[];
  /** Other pair slugs to link. */
  related: string[];
  /** How-to guide slugs to link. */
  guides: string[];
  emoji: EmojiName;
}

/** A task guide at /how-to/[slug]. */
export interface HowToGuide {
  slug: string;
  /** <title>, unique, ≤ 60 characters. */
  title: string;
  /** Meta description, unique, 120–160 characters. */
  description: string;
  h1: string;
  /** 2–3 sentence intro (Markdown inline allowed). */
  intro: string;
  /** Tool slug for the main CTA. */
  tool: string;
  toolQuery?: string;
  emoji: EmojiName;
  /** ISO 8601 duration for HowTo JSON-LD, e.g. "PT2M". */
  totalTime: string;
  /** What you need (HowTo "supply"/"tool"), e.g. ["A phone or computer", "The PDF you want to sign"]. */
  needs: string[];
  steps: { name: string; text: string }[];
  /** 2–3 short sections of extra helpful context. Body uses the Markdown subset. */
  sections: { heading: string; body: string }[];
  faqs: Faq[];
  /** Other how-to slugs. */
  relatedGuides: string[];
  /** Convert pair slugs. */
  relatedPairs: string[];
}
