import type { Metadata } from "next";
import { FaqList } from "@/components/seo/parts";
import { legal, licenseFull } from "@/lib/legal";
import { Plans } from "@/components/site/plans";

export const metadata: Metadata = {
  title: "Pricing",
  alternates: { canonical: "/pricing" },
  description: "Every Snapdeft tool is free and unlimited on your device. AI features include free daily credits — get more with Plus or Pro.",
};

const FAQ = [
  { q: "What's free?", a: "Every tool that runs on your device — scanning, PDFs, signing, QR codes, compressing, converting, on-device background removal and recording — is free with no limits, no watermark and no ads." },
  { q: "What are AI credits?", a: "AI features run on powerful cloud models, which cost us money each time. One credit covers one AI action. Free accounts get a few every day; Plus and Pro get a big monthly allowance." },
  { q: "Do unused credits roll over?", a: "Free credits reset every day at midnight UTC. Plus and Pro credits refill on the 1st of each month (UTC) and don't roll over." },
  { q: "How do I cancel?", a: "Any time, from wherever you subscribed: Account on this website, your Apple subscriptions, or Google Play. You keep the plan until the end of the period you paid for." },
  { q: "Is tax included?", a: "In the App Store and Google Play the price you see is handled by Apple or Google, including tax where it applies. On the website, any sales tax or VAT is shown at checkout before you pay." },
  { q: "When do I get my plan or credits?", a: "Immediately. Plans and AI credits are digital services, added to your account online as soon as your payment is confirmed." },
  { q: "Who sells Snapdeft plans?", a: `${legal.businessName} (${legal.legalForm}), ${legal.location}, owned by ${legal.owner} under ${licenseFull}. Every payment made here has a receipt in your account.` },
];

export default function PricingPage() {
  return (
    <div className="wrap py-16 sm:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">Free tools, and AI you only pay for if you use it</h1>
        <p className="mt-5 text-pretty text-[17px] leading-7 text-ink-2">Everything that runs on your device is free and unlimited. AI features use credits, and you get some free every day.</p>
      </div>
      <div className="mt-12 [&>div>[role=group]]:mx-auto">
        <Plans />
      </div>
      <div className="mx-auto mt-20 max-w-3xl">
        <FaqList faqs={FAQ} />
      </div>
    </div>
  );
}
