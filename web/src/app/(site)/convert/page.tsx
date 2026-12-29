import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ToolCta } from "@/components/seo/parts";
import { CONVERT_PAIRS } from "@/lib/seo/convert-pairs";

export const metadata: Metadata = {
  title: "Free file converters: HEIC, PNG, JPG, WebP, AVIF, SVG, PDF",
  description: "Convert images and PDFs in your browser, up to 30 files at a time. Pick a conversion to see how it works, which settings to use and what to watch for.",
  alternates: { canonical: "/convert" },
};

export default function ConvertIndex() {
  return (
    <div className="wrap grid gap-12 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <h1 className="max-w-2xl text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">Convert images and PDFs on your own device</h1>
        <p className="mt-5 max-w-xl text-[17px] leading-7 text-ink-2">Up to 30 files at a time, with resize, crop and quality settings. Nothing is uploaded.</p>
        <ul className="reveal-children mt-10 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {CONVERT_PAIRS.map((p) => (
            <li key={p.slug}>
              <Link href={`/convert/${p.slug}`} className="group flex items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5 transition-colors hover:border-line-strong">
                <span className="font-mono text-[15px] text-ink-3">{p.from}</span>
                <ArrowRight className="h-4 w-4 text-accent transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100" strokeWidth={1.75} />
                <span className="font-mono text-[15px] text-ink">{p.to}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <ToolCta slug="image-converter" />
      </aside>
    </div>
  );
}
