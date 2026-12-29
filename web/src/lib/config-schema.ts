import { z } from "zod";
import { CREDIT_ACTIONS, DEFAULT_CREDITS, type CreditAction } from "./ai-pricing";
import { DEFAULT_BOARD_OPTIONS, KINDS, TEMPLATES, type BoardOptions, type TemplateId } from "./boards/options";
import { EMOJI_NAMES, type EmojiName } from "./emoji";
import { TOOL_IDS, type ToolBadge, type ToolId } from "./tools";

/** Settings stored server-side and edited in /manage. Never sent to clients as-is. */
const badge = z.union([z.null(), z.enum(["new", "beta", "soon"])]);
const toolSetting = z.object({ enabled: z.boolean(), badge });

export const FEATURE_KEYS = [
  "aiChat",
  "aiOcr",
  "aiFormFill",
  "transcription",
  "summaries",
  "aiBackgrounds",
  "aiBoards",
  "priceCheck",
  "remoteBackgroundRemoval",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

export const PLAN_IDS = ["free", "plus", "pro"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
const price = z.number().min(0).max(1000);
const paidPlan = z.object({
  name: z.string().min(1).max(30),
  tagline: z.string().max(80),
  monthly: price,
  yearly: price,
  /** AI credits per calendar month (UTC). */
  creditsPerMonth: z.number().int().min(1).max(1_000_000),
  perks: z.array(z.string().min(1).max(80)).max(8),
});
export const PROMO_TONES = ["red", "dark", "lavender", "mint", "peach", "sky", "butter"] as const;
const promo = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  enabled: z.boolean(),
  title: z.string().min(1).max(60),
  subtitle: z.string().max(100),
  cta: z.string().max(30),
  href: z.string().regex(/^(\/[\w\-/#?=&.]*|https:\/\/\S+|snapdeft:\/\/\S*)$/, "Use /path, https:// or snapdeft://").max(300),
  emoji: z.enum(EMOJI_NAMES as [EmojiName, ...EmojiName[]]),
  tone: z.enum(PROMO_TONES),
});
export type Promo = z.infer<typeof promo>;

/** Editable home-page / app-home copy (dashboard → Site & apps → Content). */
const content = z.object({
  heroEyebrow: z.string().max(60),
  heroTitle: z.string().min(1).max(60),
  heroHighlight: z.string().max(40),
  heroSubtitle: z.string().max(280),
  /** Phones show this instead, so the tools stay near the top. Empty uses the full text. */
  heroSubtitleShort: z.string().max(90).default(""),
  ctaPrimary: z.string().min(1).max(30),
  ctaSecondary: z.string().max(30),
  /** Greeting in the apps, e.g. "Hello, {name} 👋". */
  appGreeting: z.string().max(40),
  faq: z.array(z.object({ q: z.string().min(1).max(120), a: z.string().min(1).max(600) })).max(12),
});
export type SiteContent = z.infer<typeof content>;

const switches = <T extends string>(ids: readonly T[]) => z.object(Object.fromEntries(ids.map((k) => [k, z.boolean()])) as Record<T, z.ZodBoolean>);
const boards = z.object({
  enabled: z.boolean(),
  sharing: z.boolean(),
  publicLink: z.boolean(),
  maxPeople: z.number().int().min(1).max(100),
  drive: z.boolean(),
  attachments: z.boolean(),
  notes: z.boolean(),
  tags: z.boolean(),
  style: z.boolean(),
  reminders: z.boolean(),
  aiImport: z.boolean(),
  maxFileMb: z.number().int().min(1).max(100),
  maxFilesPerCard: z.number().int().min(1).max(20),
  elements: switches(KINDS),
  templates: switches(TEMPLATES.map((t) => t.id) as TemplateId[]),
  title: z.string().min(1).max(80),
  subtitle: z.string().max(200),
});

const semver = z.string().regex(/^\d+\.\d+\.\d+$/, "Use x.y.z");
const optionalUrl = z.union([z.null(), z.string().url().max(500)]);

export const settingsSchema = z.object({
  /** Which generation of defaults this was saved with; see upgradeStored(). */
  rev: z.number().int().default(2),
  tools: z.object(Object.fromEntries(TOOL_IDS.map((id) => [id, toolSetting])) as Record<ToolId, typeof toolSetting>),
  features: z.object(Object.fromEntries(FEATURE_KEYS.map((k) => [k, z.boolean()])) as Record<FeatureKey, z.ZodBoolean>),
  banner: z.object({ enabled: z.boolean(), text: z.string().max(160), url: optionalUrl }),
  links: z.object({ appStore: optionalUrl, playStore: optionalUrl }),
  pcComingSoon: z.boolean(),
  maintenance: z.boolean(),
  limits: z.object({
    /** Free plan: AI credits per day (UTC). Everything on-device is free and unlimited. */
    aiRequestsPerDay: z.number().int().min(0).max(100000),
    /** Most free credits given out per day to all free users together: the ceiling on what free use can cost. */
    freePoolPerDay: z.number().int().min(0).max(10_000_000),
    maxUploadMb: z.number().int().min(1).max(30),
    maxPdfChars: z.number().int().min(10000).max(2000000),
  }),
  minAppVersion: z.object({ ios: semver, android: semver }),
  plans: z.object({
    /** Off until App Store / Play / Stripe products exist — buttons then say "Coming soon". */
    purchasesEnabled: z.boolean(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    freePerks: z.array(z.string().min(1).max(80)).max(8),
    plus: paidPlan,
    pro: paidPlan,
    /**
     * Minimum plan for individual AI features (feature key → plan). Missing = free credits work.
     * e.g. { "background.ai": "plus" } makes the AI background remover subscribers-only.
     */
    featureMinPlan: z.record(z.string().regex(/^[a-z0-9.-]{2,40}$/), z.enum(["free", "plus", "pro"])),
  }),
  promos: z.array(promo).max(8),
  content,
  boards,
  ai: z.object({
    /** AI credits each action costs the customer. */
    credits: z.object(Object.fromEntries(CREDIT_ACTIONS.map((a) => [a, z.number().int().min(1).max(1000)])) as Record<CreditAction, z.ZodNumber>),
    model: z.string().min(3).max(80),
    effort: z.enum(["low", "medium", "high"]),
    transcriptionProvider: z.enum(["deepgram", "openai", "elevenlabs"]),
    transcriptionModel: z.string().min(2).max(80),
    backgroundProvider: z.enum(["removebg", "photoroom"]),
    imageModel: z.string().min(2).max(80),
    priceCountry: z.enum(["ae", "sa", "qa", "kw", "om", "bh", "us", "gb", "in"]),
  }),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  rev: 2,
  tools: {
    scanner: { enabled: true, badge: null },
    qr: { enabled: true, badge: null },
    background: { enabled: true, badge: "new" },
    compressor: { enabled: true, badge: null },
    recorder: { enabled: true, badge: null },
    converter: { enabled: true, badge: "new" },
    "pdf-editor": { enabled: true, badge: "new" },
    notes: { enabled: true, badge: "new" },
  },
  features: {
    aiChat: true,
    aiOcr: true,
    aiFormFill: true,
    transcription: true,
    summaries: true,
    aiBackgrounds: true,
    aiBoards: true,
    priceCheck: true,
    remoteBackgroundRemoval: true,
  },
  banner: { enabled: false, text: "", url: null },
  links: { appStore: null, playStore: null },
  pcComingSoon: true,
  maintenance: false,
  limits: { aiRequestsPerDay: 3, freePoolPerDay: 500, maxUploadMb: 25, maxPdfChars: 240000 },
  minAppVersion: { ios: "1.0.0", android: "1.0.0" },
  plans: {
    purchasesEnabled: false,
    currency: "USD",
    freePerks: ["Every tool, unlimited on your device", "No watermarks, no ads", "3 AI credits every day", "Files stay on your device"],
    plus: {
      name: "Plus",
      tagline: "For everyday AI help",
      monthly: 2.99,
      yearly: 23.99,
      creditsPerMonth: 300,
      perks: ["300 AI credits a month", "AI for boards, notes and spreadsheets", "AI background remover and shadows", "Chat with long PDFs"],
    },
    pro: {
      name: "Pro",
      tagline: "For work and small business",
      monthly: 6.99,
      yearly: 54.99,
      creditsPerMonth: 1000,
      perks: ["1,000 AI credits a month", "Everything in Plus", "Recordings up to 4 hours", "Batch AI on 30 files at once"],
    },
    featureMinPlan: { "background.ai": "plus", "background.ai-shadow": "plus" },
  },
  promos: [
    { id: "chat-pdf", enabled: true, title: "Ask your PDF a question", subtitle: "Get the answer and the page it came from", cta: "Open PDF tools", href: "/tools/pdf-scanner", emoji: "robot", tone: "dark" },
    { id: "plus", enabled: true, title: "Snapdeft Plus, $2.99 a month", subtitle: "300 AI credits for boards, PDF chat, voice to-dos and photos", cta: "See plans", href: "/pricing", emoji: "gem", tone: "lavender" },
    { id: "whatsapp", enabled: true, title: "Shrink a video to fit WhatsApp", subtitle: "Compress to under 16 MB on your phone or in your browser. Free, nothing uploaded", cta: "Compress a video", href: "/tools/compressor", emoji: "rocket", tone: "mint" },
    { id: "cutout", enabled: true, title: "Product photos on a clean background", subtitle: "Cut out the subject on your device, then add a shadow and a white backdrop", cta: "Remove a background", href: "/tools/background-remover", emoji: "starstruck", tone: "peach" },
  ],
  content: {
    heroEyebrow: "Free on the web, iPhone and Android",
    heroTitle: "Scan, convert and shrink files",
    heroHighlight: "without uploading them",
    heroSubtitle: "PDF scanner, image converter, video compressor, background remover, QR codes and voice notes. Every tool runs on your device, free and unlimited. Optional AI help uses credits, with 3 free every day.",
    heroSubtitleShort: "Free tools that run on your phone. No account needed.",
    ctaPrimary: "Open the tools",
    ctaSecondary: "Get the app",
    appGreeting: "Hello, {name}",
    faq: [
      { q: "Is Snapdeft free?", a: "Yes. Every tool that runs on your device is free with no limits, no watermark and no ads. AI features use AI credits: you get 3 free every day, or a big monthly allowance with Plus or Pro." },
      { q: "Do you keep my files?", a: "No. On iPhone your files are saved on your device or in your own iCloud Drive. On Android they're saved on your phone or wherever you choose. On the website they stay in this browser only if you switch that on — clear your browser data and they're gone." },
      { q: "Do I need an account?", a: "No. Every on-device tool works without signing in. An account (passkey, Apple, Google or email) is needed for AI features, so we can give you your free daily credits — and it unlocks your own colour theme." },
      { q: "What happens when I use an AI feature?", a: "Only the file or text you choose is sent securely to the AI provider to produce your result, and it's not stored by us afterwards. The result comes straight back to you." },
      { q: "Is there a PC app?", a: "Yes — a Windows and Mac app is launching soon. Until then, every tool works right here in your browser." },
      { q: "Can I delete my account?", a: "Any time, in the app (More → Account → Delete account) or on the website under Account. It's permanent and removes your account data straight away." },
    ],
  },
  boards: DEFAULT_BOARD_OPTIONS,
  ai: {
    credits: DEFAULT_CREDITS,
    model: "claude-haiku-5-5",
    effort: "medium",
    transcriptionProvider: "deepgram",
    transcriptionModel: "nova-3",
    backgroundProvider: "photoroom",
    imageModel: "gpt-image-2.5-flare",
    priceCountry: "ae",
  },
};

/** Deep-merge stored (possibly older/partial) settings over defaults, then validate. */
export function normalizeSettings(stored: unknown): Settings {
  const merged = deepMerge(DEFAULT_SETTINGS, upgradeStored(stored));
  const parsed = settingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

/** Defaults of the first generation. Settings saved back then hold these values only because nobody changed them. */
const REV1: [string, unknown][] = [
  ["ai.model", "claude-opus-5-5"],
  ["ai.imageModel", "gpt-image-1"], // switched off by OpenAI in October 2026
  ["ai.backgroundProvider", "removebg"],
  ["limits.maxPdfChars", 400000],
  ["plans.plus.monthly", 1.99],
  ["plans.plus.yearly", 14.99],
  ["plans.plus.creditsPerMonth", 200],
  ["plans.plus.perks", ["200 AI credits a month", "AI background remover + shadows", "Voice notes → to-do lists", "Chat with long PDFs"]],
  ["plans.pro.monthly", 4.99],
  ["plans.pro.yearly", 39.99],
  ["plans.pro.creditsPerMonth", 800],
  ["plans.pro.perks", ["800 AI credits a month", "Recordings up to 4 hours", "Batch AI on 30 files at once", "Priority processing"]],
];
/** Settings saved before the credit prices changed: untouched old defaults move to the new ones, anything edited stays. */
function upgradeStored(stored: unknown): unknown {
  if (!stored || typeof stored !== "object" || ((stored as { rev?: number }).rev ?? 1) >= 2) return stored;
  const s = structuredClone(stored) as Record<string, unknown>;
  for (const [path, old] of REV1) {
    const keys = path.split(".");
    const last = keys.pop()!;
    const at = keys.reduce<Record<string, unknown> | undefined>((o, k) => o?.[k] as Record<string, unknown> | undefined, s);
    if (at && JSON.stringify(at[last]) === JSON.stringify(old)) delete at[last];
  }
  if (Array.isArray(s.promos))
    s.promos = (s.promos as Partial<Promo>[]).map((p) => {
      const now = DEFAULT_SETTINGS.promos.find((d) => d.id === p?.id);
      return now && (/\$1\.99/.test(p.title ?? "") || /Uses 1 AI credit$/.test(p.subtitle ?? "")) ? { ...p, title: now.title, subtitle: now.subtitle } : p;
    });
  s.rev = 2;
  return s;
}

function deepMerge<T>(base: T, over: unknown): T {
  if (over === undefined) return base;
  if (base === null || typeof base !== "object" || Array.isArray(base)) return (over as T) ?? base;
  if (over === null || typeof over !== "object" || Array.isArray(over)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    out[k] = k in out ? deepMerge(out[k], v) : v;
  }
  return out as T;
}

/** Shape returned by GET /api/v1/config (see docs/API.md). */
export interface PublicConfig {
  tools: Record<ToolId, { enabled: boolean; badge: ToolBadge }>;
  features: Record<FeatureKey, boolean>;
  banner: { enabled: boolean; text: string; url: string | null };
  links: { appStore: string | null; playStore: string | null };
  pcComingSoon: boolean;
  maintenance: boolean;
  limits: Settings["limits"];
  minAppVersion: Settings["minAppVersion"];
  plans: Settings["plans"];
  /** Enabled promo banners only. */
  promos: Promo[];
  content: SiteContent;
  boards: BoardOptions;
  /** AI credits each action costs. */
  credits: Settings["ai"]["credits"];
}

export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  tools: DEFAULT_SETTINGS.tools,
  features: Object.fromEntries(FEATURE_KEYS.map((k) => [k, false])) as Record<FeatureKey, boolean>,
  banner: DEFAULT_SETTINGS.banner,
  links: DEFAULT_SETTINGS.links,
  pcComingSoon: true,
  maintenance: false,
  limits: DEFAULT_SETTINGS.limits,
  minAppVersion: DEFAULT_SETTINGS.minAppVersion,
  plans: DEFAULT_SETTINGS.plans,
  promos: DEFAULT_SETTINGS.promos,
  content: DEFAULT_SETTINGS.content,
  boards: DEFAULT_BOARD_OPTIONS,
  credits: DEFAULT_SETTINGS.ai.credits,
};
