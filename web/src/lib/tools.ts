import type { EmojiName } from "./emoji";

export const TOOL_IDS = ["scanner", "qr", "background", "compressor", "recorder", "converter", "pdf-editor", "notes"] as const;
export type ToolId = (typeof TOOL_IDS)[number];
export type ToolBadge = null | "new" | "beta" | "soon";

export interface ToolMeta {
  id: ToolId;
  slug: string;
  name: string;
  short: string;
  description: string;
  highlights: string[];
  /** Brand-adjacent hue (legacy; tiles now use the pastel token `--p-<id>`). */
  hue: string;
  /** 3D emoji shown on the tool's pastel card. */
  emoji: EmojiName;
  /** Highlights that use AI (and AI credits) — shown with the ✦ sparkle. Everything else is free & unlimited. */
  ai: string[];
}

export const TOOLS: ToolMeta[] = [
  {
    id: "scanner",
    slug: "pdf-scanner",
    name: "Scan & PDF",
    short: "Scan, sign, compress & chat with PDFs",
    description:
      "Turn photos into clean PDFs, merge and compress them, add your signature, read text in Arabic and English, auto-fill forms — or just ask your PDF a question.",
    highlights: ["Images → PDF", "Merge & compress", "Sign", "Arabic/English OCR", "Chat with PDF", "Auto-fill forms"],
    hue: "#E5243B",
    emoji: "page",
    ai: ["Chat with PDF", "Auto-fill forms", "Arabic/English OCR"],
  },
  {
    id: "qr",
    slug: "qr-barcode",
    name: "QR & Barcode",
    short: "Scan, create and share codes",
    description:
      "Scan any QR or barcode, create codes for links, contacts and Wi-Fi, keep a searchable history with notes, and check prices from a product barcode.",
    highlights: ["Live camera scan", "Wi-Fi sharing", "Price check", "History with notes"],
    hue: "#B5162C",
    emoji: "phone",
    ai: ["Price check"],
  },
  {
    id: "background",
    slug: "background-remover",
    name: "Background Remover",
    short: "Cut-outs and product shots in a tap",
    description:
      "Lift the subject out of any photo, drop it on a clean studio backdrop for marketplace-ready product shots, batch-edit a whole catalogue, or generate a new background with AI.",
    highlights: ["One-tap product shot", "Batch editing", "AI backgrounds", "Transparent PNG"],
    hue: "#F2525A",
    emoji: "scissors",
    ai: ["AI backgrounds"],
  },
  {
    id: "compressor",
    slug: "compressor",
    name: "Compressor",
    short: "Shrink videos, photos & PDFs",
    description:
      "Make big files small enough for WhatsApp and email. Pick “Fit under 16 MB”, drop in a batch and Snapdeft does the maths.",
    highlights: ["Fit under 16 MB", "Email 25 MB", "Batch queue", "Video, image, PDF"],
    hue: "#8E0E20",
    emoji: "clamp",
    ai: [],
  },
  {
    id: "recorder",
    slug: "voice-recorder",
    name: "Voice Recorder",
    short: "Record, transcribe, summarise",
    description:
      "Record meetings and lectures, get a transcript with speaker labels, then a clean summary with action items you can export to Notes or Docs.",
    highlights: ["Speaker labels", "AI action items", "Export to Docs", "Live waveform"],
    hue: "#FF6B78",
    emoji: "mic",
    ai: ["Speaker labels", "AI action items"],
  },
  {
    id: "converter",
    slug: "image-converter",
    name: "Image Converter",
    short: "Convert, resize, strip location",
    description:
      "Convert HEIC, PNG, JPG and WebP, resize for Instagram, WhatsApp or passport photos, and remove hidden location data before you share.",
    highlights: ["HEIC → JPG", "Social presets", "Passport photo", "Remove metadata"],
    hue: "#C81E34",
    emoji: "camera",
    ai: [],
  },
  {
    id: "pdf-editor",
    slug: "pdf-editor",
    name: "PDF Studio",
    short: "View, sign, edit & send back PDFs",
    description:
      "Open any PDF or document, draw and write on it, sign it, fill forms, reorder pages, then share it straight back — all in your browser. Your file never touches our servers.",
    highlights: ["PDF & Word viewer", "Sign & draw", "Fill forms", "Page tools", "Share back", "Summarise", "Ask this PDF", "Translate page"],
    hue: "#A3122A",
    emoji: "memo",
    ai: ["Summarise", "Ask this PDF", "Translate page"],
  },
  {
    id: "notes",
    slug: "notes",
    name: "Notes & To-do",
    short: "Pastel notes, to-dos and reminders",
    description:
      "Jot pastel notes anywhere, plan your day with to-do lists and gentle reminders — or just talk, and AI turns your voice into a tidy to-do list. Everything stays on your device.",
    highlights: ["Pastel notes", "To-do lists", "Reminders & tones", "Voice → to-do", "Backup to your drive"],
    hue: "#D63447",
    emoji: "notepad",
    ai: ["Voice → to-do"],
  },
];

export const toolById = (id: ToolId) => TOOLS.find((t) => t.id === id)!;
export const toolBySlug = (slug: string) => TOOLS.find((t) => t.slug === slug);
export const toolHref = (id: ToolId) => `/tools/${toolById(id).slug}`;
