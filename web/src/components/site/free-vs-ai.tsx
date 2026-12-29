import { Check } from "lucide-react";
import { Sparkle } from "./ai-badge";

const FREE = [
  "Scan, sign and compress PDFs",
  "Convert HEIC, AVIF, WebP, PNG, SVG and PDF",
  "Up to 30 files at once",
  "QR and barcode reader and maker",
  "On-device background remover",
  "Video and image compressor",
  "Voice recorder, notes and to-dos",
  "No watermark, no ads, no sign-up",
];
const AI = [
  "Chat with any PDF",
  "Voice notes turned into to-do lists",
  "Meeting transcripts with speakers",
  "AI background remover with shadows",
  "AI backgrounds from a prompt",
  "Form auto-fill and price check",
];

/** Makes it obvious that almost everything is free, and lists the AI extras plainly. */
export function FreeVsAi() {
  return (
    <section className="wrap pb-20 sm:pb-24" aria-labelledby="free-vs-ai">
      <div className="grid overflow-hidden rounded-[28px] border border-line bg-surface lg:grid-cols-[1.3fr_1fr]">
        <div className="p-6 sm:p-10">
          <p className="text-sm text-ink-2">Free, unlimited</p>
          <h2 id="free-vs-ai" className="mt-2 text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink sm:text-[32px]">
            Almost everything is free
          </h2>
          <p className="mt-2 max-w-md text-[15px] leading-6 text-ink-2">These tools run on your device, so there is nothing to meter.</p>
          <ul className="mt-8 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {FREE.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-ink">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2.25} />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-line bg-paper p-6 sm:p-10 lg:border-s lg:border-t-0">
          <p className="flex items-center gap-1.5 text-sm text-accent">
            <Sparkle className="h-3.5 w-3.5" /> AI credits
          </p>
          <h2 className="mt-2 text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink sm:text-[32px]">Optional AI extras</h2>
          <p className="mt-2 text-[15px] leading-6 text-ink-2">3 free credits every day. Plus from $1.99 a month.</p>
          <ul className="mt-8 grid gap-3">
            {AI.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-sm text-ink">
                <Sparkle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
