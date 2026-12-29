/** Public, non-secret site settings. Change these in one place. Business and license details: ./legal.ts */
export const site = {
  name: "Snapdeft",
  tagline: "Everyday tools, done in a snap.",
  description:
    "Scan & sign PDFs, read QR codes, remove backgrounds, compress videos and transcribe voice notes — in one simple app. Your files stay on your device.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://snapdeft.com",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@snapdeft.com",
  privacyEmail: process.env.NEXT_PUBLIC_PRIVACY_EMAIL ?? "privacy@snapdeft.com",
} as const;
