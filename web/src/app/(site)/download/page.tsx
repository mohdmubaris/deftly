import { Apple, Bell, Cloud, LayoutGrid, MonitorSmartphone, Smartphone } from "lucide-react";
import type { Metadata } from "next";
import { Aurora } from "@/components/site/aurora";
import { PhoneMock } from "@/components/site/phone-mock";
import { PcSoonBadge, StoreBadges } from "@/components/site/store-badges";

export const metadata: Metadata = {
  title: "Get the app",
  description: "Deftly for iPhone and Android — widgets, Live Activities, iCloud Drive and Face ID lock. Windows & Mac app launching soon.",
};

const IOS = [
  { icon: MonitorSmartphone, text: "Dynamic Island & Live Activities for recording and compression" },
  { icon: LayoutGrid, text: "Home Screen, Lock Screen and Control Center widgets" },
  { icon: Cloud, text: "Save to your iPhone or your own iCloud Drive" },
  { icon: Bell, text: "Notifications when long tasks finish" },
];
const ANDROID = [
  { icon: LayoutGrid, text: "Home screen widgets and app shortcuts" },
  { icon: Bell, text: "Live progress notifications" },
  { icon: Smartphone, text: "Save to your phone, SD card or any cloud folder" },
  { icon: MonitorSmartphone, text: "Material You colours or your own" },
];

export default function DownloadPage() {
  return (
    <section className="relative">
      <Aurora />
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-14 lg:grid-cols-2">
        <div className="animate-rise">
          <h1 className="text-balance text-4xl font-extrabold tracking-[-0.04em] text-ink sm:text-6xl">
            Deftly in your <span className="text-grad">pocket.</span>
          </h1>
          <p className="mt-4 max-w-lg text-lg text-ink-2">Free on iPhone and Android. Every tool works offline on your device — sign in only when you want AI extras.</p>
          <StoreBadges className="mt-8" showPc={false} />
          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="flex items-center gap-2 font-semibold text-ink">
                <Apple className="h-5 w-5" /> iPhone
              </p>
              <ul className="mt-3 space-y-2">
                {IOS.map((f) => (
                  <li key={f.text} className="flex gap-2 text-sm text-ink-2">
                    <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> {f.text}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="flex items-center gap-2 font-semibold text-ink">
                <Smartphone className="h-5 w-5" /> Android
              </p>
              <ul className="mt-3 space-y-2">
                {ANDROID.map((f) => (
                  <li key={f.text} className="flex gap-2 text-sm text-ink-2">
                    <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> {f.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-10">
            <p className="mb-3 font-semibold text-ink">On a computer?</p>
            <PcSoonBadge />
            <p className="mt-2 text-sm text-ink-3">Until then, every tool works right here in your browser.</p>
          </div>
        </div>
        <PhoneMock />
      </div>
    </section>
  );
}
