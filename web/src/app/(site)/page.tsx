import { Bell, Fingerprint, Globe, Languages, LayoutGrid, Lock, MonitorSmartphone, Palette, Vibrate } from "lucide-react";
import { SectionTitle } from "@/components/ui/card";
import { Sparkle } from "@/components/site/ai-badge";
import { Aurora } from "@/components/site/aurora";
import { Emoji3D } from "@/components/site/emoji3d";
import { HeroCopy, HomeFaq } from "@/components/site/home-content";
import { FreeVsAi } from "@/components/site/free-vs-ai";
import { Plans } from "@/components/site/plans";
import { PromoBanners } from "@/components/site/promo-banners";
import { IslandDemo as IslandDemoClient } from "@/components/site/island-demo";
import { PhoneMock } from "@/components/site/phone-mock";
import { PcSoonBadge, StoreBadges } from "@/components/site/store-badges";
import { ToolCard } from "@/components/site/tool-card";
import { ACCENTS } from "@/lib/accent";
import { TOOLS } from "@/lib/tools";

const MARQUEE: { t: string; ai?: boolean }[] = [
  { t: "Images → PDF" }, { t: "Sign PDFs" }, { t: "Arabic & English OCR", ai: true }, { t: "Chat with your PDF", ai: true }, { t: "Auto-fill forms", ai: true },
  { t: "Wi-Fi QR" }, { t: "Price check", ai: true }, { t: "Remove backgrounds" }, { t: "AI backgrounds", ai: true }, { t: "Fit under 16 MB" },
  { t: "Batch compress" }, { t: "Speaker labels", ai: true }, { t: "Action items", ai: true }, { t: "HEIC → JPG" }, { t: "Passport photo size" },
];


export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section data-bleed className="relative overflow-hidden">
        <Aurora />
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-[132px] lg:grid-cols-[1.1fr_0.9fr] lg:pt-[168px]">
          <div className="animate-rise">
            <HeroCopy />
            <StoreBadges className="mt-8" />
          </div>
          <PhoneMock />
        </div>
      </section>

      {/* Promo banners (managed in the dashboard) */}
      <PromoBanners className="mx-auto max-w-6xl" />

      {/* Looping marquee */}
      <section aria-label="Features" className="mt-10 border-y border-line bg-surface/60 py-4">
        <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
          <div className="flex w-max animate-marquee gap-3 hover:[animation-play-state:paused]">
            {[...MARQUEE, ...MARQUEE].map((m, i) => (
              <span key={i} className={m.ai ? "bg-grad flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-white" : "flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-2"}>
                {m.ai ? <Sparkle className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-accent" />} {m.t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Tools */}
      <section className="mx-auto max-w-6xl px-5 py-24" id="tools">
        <SectionTitle className="reveal" eyebrow="The toolkit" title="Everything you reach for, in one place." subtitle="No ads, no clutter, no watermark. Open a tool, drop your file, done. ✦ marks AI features, which use credits." />
        <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {TOOLS.map((t, i) => (
            <ToolCard key={t.id} tool={t} index={i} />
          ))}
        </div>
      </section>

      <FreeVsAi />

      {/* Privacy */}
      <section className="relative overflow-hidden bg-[#0b0b0c] py-24 text-white">
        <div aria-hidden className="bg-grad-animated absolute -top-40 start-1/2 h-80 w-[700px] -translate-x-1/2 rounded-full opacity-40 blur-[120px]" />
        <div className="relative mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-spark">Privacy first</p>
            <h2 className="text-balance text-3xl font-bold tracking-[-0.03em] sm:text-[42px] sm:leading-[1.08]">Your files stay yours. Always.</h2>
            <p className="mt-4 text-lg leading-relaxed text-white/70">Deftly never keeps a copy of your files. You choose where they live — and only you can see them.</p>
          </div>
          <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {([
              { emoji: "phone", title: "On your device", text: "Saved in the Deftly folder in Files on iPhone, or wherever you pick on Android." },
              { emoji: "laptop", title: "In your iCloud", text: "Turn on iCloud Drive and your files sync across your Apple devices — in your account, not ours." },
              { emoji: "lock", title: "In this browser only", text: "On the website, results stay in your browser if you want. Clear your browser data and they're gone." },
              { emoji: "shield", title: "Private AI", text: "AI features send only what you choose, encrypted, and nothing is kept afterwards." },
            ] as const).map((c, i) => (
              <div key={c.title} className="relative rounded-[24px] border border-white/10 bg-white/[0.04] p-4 transition hover:border-spark/50 sm:p-6">
                <Emoji3D name={c.emoji} size={56} motion={i % 2 ? "wiggle" : "bob"} className="h-11 w-11 sm:h-14 sm:w-14" />
                <h3 className="mt-3 text-[15px] font-bold sm:text-lg">{c.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-white/65 sm:text-base">{c.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 flex items-center gap-2 text-sm text-white/60">
            <Lock className="h-4 w-4" /> AI features send only what you choose, over an encrypted connection, and nothing is stored afterwards.{" "}
            <a href="/privacy" className="underline underline-offset-4 hover:text-white">Read the Privacy Policy</a>
          </p>
        </div>
      </section>

      {/* App features bento */}
      <section className="mx-auto max-w-6xl px-5 py-24">
        <SectionTitle className="reveal" eyebrow="Made for your phone" title="Feels at home on iPhone and Android." subtitle="Widgets, Live Activities, haptics and your own colours — the little things that make it a joy to use." />
        <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
          <div className="card relative col-span-2 overflow-hidden p-6">
            <MonitorSmartphone className="h-6 w-6 text-accent" />
            <h3 className="mt-3 text-xl font-bold text-ink">Dynamic Island & Live Activities</h3>
            <p className="mt-1 max-w-md text-ink-2">Watch a recording timer, a compression ring or a scan result right from your Lock Screen and the Dynamic Island.</p>
            <div className="mt-6 rounded-3xl bg-surface-2 py-6">
              <div className="mx-auto w-fit">
                <IslandShowcase />
              </div>
            </div>
          </div>
          <div className="card col-span-2 p-6 md:col-span-1">
            <Palette className="h-6 w-6 text-accent" />
            <h3 className="mt-3 text-xl font-bold text-ink">Your colours</h3>
            <p className="mt-1 text-ink-2">Light, dark or system for everyone — sign in to pick from 9 themes or any colour you like.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {ACCENTS.map((a) => (
                <span key={a.id} className="h-8 w-8 rounded-full ring-2 ring-surface" style={{ background: a.hex }} title={a.name} />
              ))}
              <span className="h-8 w-8 rounded-full ring-2 ring-surface" style={{ background: "conic-gradient(#e5243b, #f2601e, #d98e00, #0fa57a, #0a84ff, #5b4dff, #e5243b)" }} title="Your own colour" />
            </div>
          </div>
          {[
            { icon: LayoutGrid, title: "Widgets & controls", text: "Scan or record in one tap from your Home Screen, Lock Screen or Control Center." },
            { icon: Vibrate, title: "Satisfying haptics", text: "A gentle tap when a code is found, a file is saved or a recording starts." },
            { icon: Bell, title: "Helpful notifications", text: "Know the moment a long compression or transcript is ready." },
            { icon: Fingerprint, title: "Face ID lock", text: "Keep your scans and recordings private with Face ID or fingerprint." },
            { icon: Languages, title: "English & العربية", text: "Fully translated with proper right-to-left layouts, including Arabic text recognition." },
            { icon: Globe, title: "Works everywhere", text: "iPhone, Android and the web today. Windows & Mac soon." },
          ].map((f) => (
            <div key={f.title} className="card p-4 sm:p-6">
              <f.icon className="h-6 w-6 text-accent" />
              <h3 className="mt-3 text-[15px] font-bold text-ink sm:text-lg">{f.title}</h3>
              <p className="mt-1 text-[13px] text-ink-2 sm:text-base">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Plans */}
      <section className="mx-auto max-w-6xl px-5 pb-24" id="pricing">
        <SectionTitle className="reveal" eyebrow="Pricing" title="Free tools. Fair AI." subtitle="Everything on your device is free and unlimited. AI features use credits — 3 free every day, or plenty more for less than a coffee a month." center />
        <div className="mt-14">
          <Plans compact />
        </div>
      </section>

      {/* Platforms */}
      <section className="mx-auto max-w-6xl px-5">
        <div className="ring-grad rounded-[34px] p-[2px]">
          <div className="relative overflow-hidden rounded-[32px] bg-[#0b0b0c] px-6 py-14 text-center text-white sm:px-12">
            <div aria-hidden className="bg-grad-animated absolute inset-x-0 -bottom-32 mx-auto h-64 w-3/4 rounded-full opacity-50 blur-[100px]" />
            <h2 className="relative text-balance text-3xl font-bold tracking-[-0.03em] sm:text-5xl">Take Deftly everywhere.</h2>
            <p className="relative mx-auto mt-4 max-w-xl text-lg text-white/70">Free on iPhone, Android and the web. A desktop app for Windows and Mac is on the way.</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <StoreBadges showPc={false} className="justify-center" />
              <PcSoonBadge className="border-white/30 bg-white/5 text-white" />
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-5 py-24">
        <SectionTitle className="reveal" eyebrow="Questions" title="Good to know" center />
        <HomeFaq />
      </section>
    </>
  );
}

function IslandShowcase() {
  return (
    <div className="flex flex-col items-center gap-3">
      <IslandDemoClient />
      <p className="text-xs text-ink-3">Live preview — loops through recording, compressing and scanning</p>
    </div>
  );
}
