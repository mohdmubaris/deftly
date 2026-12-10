import type { Metadata } from "next";
import { SectionTitle } from "@/components/ui/card";
import { Plans } from "@/components/site/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Every Deftly tool is free and unlimited on your device. AI features include free daily credits — get more with Plus or Pro.",
};

const FAQ = [
  { q: "What's free?", a: "Every tool that runs on your device — scanning, PDFs, signing, QR codes, compressing, converting, on-device background removal and recording — is free with no limits, no watermark and no ads." },
  { q: "What are AI credits?", a: "AI features run on powerful cloud models, which cost us money each time. One credit covers one AI action. Free accounts get a few every day; Plus and Pro get a big monthly allowance." },
  { q: "Do unused credits roll over?", a: "Free credits reset every day at midnight UTC. Plus and Pro credits refill on the 1st of each month (UTC) and don't roll over." },
  { q: "How do I cancel?", a: "Plans are subscriptions through the App Store or Google Play. Cancel any time in your phone's subscription settings — you keep your plan until the end of the period." },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
      <SectionTitle eyebrow="Pricing" title="Free tools. Fair AI." subtitle="All tools are free and unlimited on your device. Only AI features use credits — and you get some free every day." center />
      <div className="mt-14">
        <Plans />
      </div>
      <div className="mx-auto mt-20 grid max-w-3xl gap-3">
        {FAQ.map((f) => (
          <details key={f.q} className="card group p-0 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-lg font-semibold text-ink">
              {f.q}
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-accent transition group-open:rotate-45">+</span>
            </summary>
            <p className="px-6 pb-6 leading-relaxed text-ink-2">{f.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
