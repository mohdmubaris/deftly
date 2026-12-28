/** Public, non-secret site settings. Change these in one place. */
export const site = {
  name: "Deftly",
  tagline: "Everyday tools, done deftly.",
  description:
    "Scan & sign PDFs, read QR codes, remove backgrounds, compress videos and transcribe voice notes — in one simple app. Your files stay on your device.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://deftly.app",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@deftly.app",
  privacyEmail: process.env.NEXT_PUBLIC_PRIVACY_EMAIL ?? "privacy@deftly.app",
  /** Legal entity shown in the Privacy Policy and Terms. Replace before launch. */
  legalEntity: process.env.NEXT_PUBLIC_LEGAL_ENTITY ?? "Deftly",
  legalAddress: process.env.NEXT_PUBLIC_LEGAL_ADDRESS ?? "Dubai, United Arab Emirates",
  governingLaw: process.env.NEXT_PUBLIC_GOVERNING_LAW ?? "the laws of the United Arab Emirates as applied in the Emirate of Dubai",
  legalUpdated: "29 December 2026",
} as const;
