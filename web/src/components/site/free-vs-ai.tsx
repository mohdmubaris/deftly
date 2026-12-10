import { Check } from "lucide-react";
import { AiBadge, Sparkle } from "./ai-badge";
import { Emoji3D } from "./emoji3d";

const FREE = [
  "Scan, sign & compress PDFs",
  "Convert images — HEIC, AVIF, WebP, PNG, SVG, PDF",
  "Up to 30 files at once",
  "QR & barcode reader and maker",
  "On-device background remover",
  "Video & image compressor",
  "Voice recorder, notes & to-dos",
  "No watermark, no ads, no sign-up",
];
const AI = [
  "Chat with any PDF",
  "Voice notes → to-do lists",
  "Meeting transcripts with speakers",
  "Pro-grade AI background remover + shadows",
  "AI backgrounds from a prompt",
  "Auto-fill forms, price check",
];

/** Makes it obvious that almost everything is free — and what the ✦ AI extras are. */
export function FreeVsAi() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-24" aria-labelledby="free-vs-ai">
      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="reveal relative overflow-hidden rounded-[32px] p-7 sm:p-10" style={{ background: "var(--p-qr)", color: "var(--p-ink)" }}>
          <Emoji3D name="party" size={120} motion="bob" className="absolute -top-2 end-4 h-24 w-24 sm:h-32 sm:w-32" />
          <p className="text-sm font-bold uppercase tracking-[0.14em] opacity-70">Free forever</p>
          <h2 id="free-vs-ai" className="mt-2 max-w-[70%] text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">
            Almost everything is free.
          </h2>
          <p className="mt-2 max-w-md opacity-80">Runs on your device, so it costs us nothing — and costs you nothing. Unlimited.</p>
          <ul className="mt-6 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {FREE.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-[15px] font-medium">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#1d1b22] text-white">
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="reveal bg-grad-animated relative overflow-hidden rounded-[32px] p-7 text-white sm:p-10">
          <Sparkle className="absolute end-8 top-8 h-16 w-16 animate-twinkle opacity-90" />
          <Sparkle className="absolute end-28 top-24 h-6 w-6 animate-twinkle opacity-70 [animation-delay:-1s]" />
          <AiBadge onAccent label="AI when you want it" />
          <h2 className="mt-4 max-w-[80%] text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">Smart extras, fair price.</h2>
          <p className="mt-2 opacity-85">3 free AI credits every day. Plus from $1.99/mo.</p>
          <ul className="mt-6 grid gap-2.5">
            {AI.map((f) => (
              <li key={f} className="flex items-start gap-2.5 text-[15px] font-medium">
                <Sparkle className="mt-0.5 h-4 w-4 shrink-0" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
