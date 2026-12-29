import { Bell, Cloud, Fingerprint, Globe, HardDrive, Languages, LayoutGrid, Lock, MonitorSmartphone, ShieldCheck, Vibrate } from "lucide-react";
import { SectionTitle } from "@/components/ui/card";
import { HeroCopy, HomeFaq } from "@/components/site/home-content";
import { HomeShortcuts } from "@/components/site/home-phone";
import { HeroPreview } from "@/components/site/hero-preview";
import { FreeVsAi } from "@/components/site/free-vs-ai";
import { Plans } from "@/components/site/plans";
import { PromoBanners } from "@/components/site/promo-banners";
import { PopularTasks } from "@/components/site/popular-tasks";
import { IslandDemo } from "@/components/site/island-demo";
import { FlatScene } from "@/components/site/flat-icons";
import { StoreBadges } from "@/components/site/store-badges";
import { ToolCard } from "@/components/site/tool-card";
import { FeatureIcon } from "@/components/site/tool-icon";
import { ACCENTS } from "@/lib/accent";
import { BoardsTeaser } from "@/components/boards/intro";
import { TOOLS } from "@/lib/tools";

const FORMATS = ["PDF", "HEIC", "AVIF", "WebP", "JPG", "PNG", "SVG", "TIFF", "MP4", "M4A", "QR", "EAN-13"];

const PRIVACY = [
  { icon: HardDrive, title: "On your device", text: "Saved in the Snapdeft folder in Files on iPhone, or wherever you pick on Android" },
  { icon: Cloud, title: "In your own cloud", text: "Keep backups in iCloud Drive, Google Drive or any drive app — your account, not ours" },
  { icon: Lock, title: "In this browser only", text: "On the website, results stay in your browser if you want. Clear your data and they're gone" },
  { icon: ShieldCheck, title: "AI without keeping", text: "AI features send only the file you choose, encrypted, and nothing is stored afterwards" },
];

const APP_FEATURES = [
  { icon: LayoutGrid, title: "Widgets and controls", text: "Scan or record in one tap from the Home Screen, Lock Screen or Control Center" },
  { icon: Vibrate, title: "Haptics", text: "A light tap when a code is found, a file is saved or a recording starts" },
  { icon: Bell, title: "Notifications", text: "Know when a long compression or transcript is ready, and get your to-do reminders" },
  { icon: Fingerprint, title: "Face ID lock", text: "Keep scans and recordings private with Face ID or fingerprint" },
  { icon: Languages, title: "English and العربية", text: "Fully translated, with right-to-left layouts and Arabic text recognition" },
  { icon: Globe, title: "Web, iPhone, Android", text: "The same tools everywhere. Windows and Mac apps are on the way" },
];

export default function HomePage() {
  return (
    <>
      {/* Hero: copy on the left, one real screen of the product on the right */}
      <section data-bleed className="border-line sm:border-b">
        <div className="wrap grid items-center gap-12 pb-5 pt-[96px] sm:pb-16 sm:pt-[120px] lg:min-h-[640px] lg:grid-cols-[1fr_1fr] lg:gap-16 lg:pb-20 lg:pt-[136px]">
          <div className="animate-rise">
            <HeroCopy />
            <StoreBadges className="mt-10 max-sm:hidden" />
          </div>
          <div className="min-w-0 max-sm:hidden">
            <HeroPreview />
          </div>
        </div>
        <div className="border-t border-line max-sm:hidden">
          <div className="wrap flex items-center gap-6 py-4">
            <span className="shrink-0 text-[13px] text-ink-3">Works with</span>
            <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]" aria-label={`Supported formats: ${FORMATS.join(", ")}`}>
              <div className="flex w-max animate-marquee gap-8 hover:[animation-play-state:paused]" aria-hidden>
                {[...FORMATS, ...FORMATS, ...FORMATS, ...FORMATS].map((f, i) => (
                  <span key={i} className="font-mono text-xs text-ink-2">
                    {f}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tools come right after the format strip, before the banners */}
      <section className="wrap sm:py-20" id="tools">
        <SectionTitle className="reveal max-sm:sr-only" eyebrow="Tools" title="Every file job, one place" subtitle="Open a tool, drop a file, save the result. No ads, no watermark, no account needed." />
        <div className="reveal-children grid grid-cols-2 gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-4">
          {TOOLS.map((t) => (
            <ToolCard key={t.id} tool={t} />
          ))}
        </div>
      </section>

      <HomeShortcuts />

      {/* Promo banners (managed in the dashboard) */}
      <PromoBanners className="mb-14 mt-10 sm:mb-20 sm:mt-0" />

      <BoardsTeaser />

      <FreeVsAi />

      {/* Privacy */}
      <section className="lazy-section border-y border-line bg-surface">
        <div className="wrap grid gap-8 py-14 sm:gap-12 sm:py-24 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <SectionTitle className="reveal" eyebrow="Privacy" title="Your files stay with you" subtitle="Snapdeft never keeps a copy of your files. You choose where they live, and only you can see them." />
            <p className="readout mt-8 inline-flex items-center gap-2 rounded-[12px] border border-line bg-paper px-3 py-2">
              <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden /> Files stored on Snapdeft servers: 0
            </p>
          </div>
          <ul aria-label="Where your files stay" className="phone-rail reveal-children grid gap-x-8 gap-y-8 sm:grid-cols-2">
            {PRIVACY.map((p) => (
              <li key={p.title}>
                <FeatureIcon icon={p.icon} />
                <h3 className="mt-4 text-base font-medium text-ink">{p.title}</h3>
                <p className="mt-1 text-sm leading-6 text-ink-2">{p.text}</p>
              </li>
            ))}
            <li className="max-sm:!w-auto max-sm:!border-0 max-sm:!bg-transparent max-sm:self-center sm:col-span-2">
              <a href="/privacy" className="text-sm text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink">
                Read the privacy policy
              </a>
            </li>
          </ul>
        </div>
      </section>

      {/* Apps */}
      <section className="wrap py-14 sm:py-24">
        <SectionTitle className="reveal" eyebrow="Apps" title="Built for iPhone and Android" subtitle="Widgets, Live Activities, haptics and reminders — the parts of a phone that make small jobs quicker." />
        <div className="mt-10 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="card p-6">
            <FeatureIcon icon={MonitorSmartphone} />
            <h3 className="mt-4 text-base font-medium text-ink">Dynamic Island and Live Activities</h3>
            <p className="mt-1 max-w-md text-sm leading-6 text-ink-2">Follow a recording timer, a compression or a scan from the Lock Screen and the Dynamic Island.</p>
            <div className="mt-6 grid place-items-center rounded-[18px] bg-surface-2 py-8">
              <IslandDemo />
            </div>
          </div>
          <div className="card p-6">
            <h3 className="text-base font-medium text-ink">Your accent colour</h3>
            <p className="mt-1 text-sm leading-6 text-ink-2">Light, dark or system for everyone. Signed in, choose one of nine accents or any colour you like.</p>
            <div className="mt-6 grid grid-cols-5 gap-3">
              {ACCENTS.map((a) => (
                <span key={a.id} className="aspect-square rounded-full border border-line" style={{ background: a.hex }} title={a.name} />
              ))}
            </div>
          </div>
        </div>
        <ul aria-label="App features" className="phone-rail reveal-children mt-8 grid sm:mt-12 grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {APP_FEATURES.map((f) => (
            <li key={f.title}>
              <FeatureIcon icon={f.icon} />
              <h3 className="mt-4 text-base font-medium text-ink">{f.title}</h3>
              <p className="mt-1 text-sm leading-6 text-ink-2">{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Plans */}
      <section className="lazy-section border-t border-line" id="pricing">
        <div className="wrap py-14 sm:py-24">
          <SectionTitle className="reveal" eyebrow="Pricing" title="Free tools, fairly priced AI" subtitle="Everything that runs on your device is free and unlimited. AI features use credits: 3 free every day, or more from $1.99 a month." />
          <div className="mt-10">
            <Plans compact />
          </div>
        </div>
      </section>

      {/* Platforms */}
      <section className="wrap ">
        <div className="flex flex-col items-start justify-between gap-8 overflow-hidden rounded-[28px] bg-accent px-6 pt-10 text-accent-ink sm:px-12 lg:flex-row lg:items-center lg:pt-0">
          <div className="lg:py-14">
            <h2 className="text-[28px] font-medium leading-tight tracking-[-0.02em] sm:text-4xl">Take Snapdeft with you</h2>
            <p className="mt-3 max-w-lg text-[17px] leading-7">Free on iPhone, Android and the web. A desktop app for Windows and Mac is coming.</p>
            <StoreBadges showPc={false} className="mt-8 [&>*]:!bg-white [&>*]:!text-[#1c1a17]" />
          </div>
          <FlatScene className="w-full max-w-[420px] self-center lg:-mb-2 lg:self-end" />
        </div>
      </section>

      <PopularTasks />

      {/* FAQ */}
      <section className="wrap py-14 sm:py-24 [&>*]:mx-auto [&>*]:max-w-3xl">
        <SectionTitle title="Questions" />
        <HomeFaq />
      </section>
    </>
  );
}
