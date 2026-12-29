import { Suspense, type ReactNode } from "react";
import { AnalyticsTracker } from "@/components/site/analytics-tracker";
import { BottomNav } from "@/components/site/bottom-nav";
import { Banner, MaintenanceNotice } from "@/components/site/banner";
import { CommandPalette } from "@/components/site/command-palette";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { Splash } from "@/components/site/splash";
import { JsonLd } from "@/components/seo/json-ld";
import { siteLd } from "@/lib/legal";
import { splashInitScript } from "@/lib/splash";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: splashInitScript }} />
      <JsonLd data={siteLd} />
      <Splash />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink">
        Skip to content
      </a>
      <Banner />
      <MaintenanceNotice />
      <SiteHeader />
      {/* Pages start below the floating header; a first section marked data-bleed runs under it instead. */}
      <main id="main" className="relative pt-[calc(76px+env(safe-area-inset-top))] sm:pt-[88px] has-[>[data-bleed]:first-child]:pt-0">
        {children}
      </main>
      <SiteFooter />
      <BottomNav />
      <CommandPalette />
      <Suspense fallback={null}>
        <AnalyticsTracker />
      </Suspense>
    </>
  );
}
