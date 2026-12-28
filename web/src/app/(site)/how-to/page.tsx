import type { Metadata } from "next";
import Link from "next/link";
import { ToolIcon } from "@/components/site/tool-icon";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "How-to guides for PDFs, photos, video and voice notes",
  description: "Short step-by-step guides: sign and shrink PDFs, scan with a phone, remove backgrounds, make a Wi-Fi QR code, fit a video into WhatsApp and more.",
  alternates: { canonical: "/how-to" },
};

export default function HowToIndex() {
  const groups = TOOLS.map((t) => ({ tool: t, guides: HOW_TO_GUIDES.filter((g) => g.tool === t.slug) })).filter((g) => g.guides.length);
  return (
    <div className="wrap pt-12 sm:pt-16">
      <h1 className="max-w-3xl text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">Short guides for jobs that should take two minutes</h1>
      <div className="mt-12 columns-1 gap-4 md:columns-2 xl:columns-3">
        {groups.map(({ tool, guides }) => (
          <section key={tool.id} className="card mb-4 break-inside-avoid p-6">
            <h2 className="flex items-center gap-3 text-[17px] font-medium text-ink">
              <ToolIcon id={tool.id} size="sm" /> {tool.name}
            </h2>
            <ul className="mt-4">
              {guides.map((g) => (
                <li key={g.slug} className="border-t border-line">
                  <Link href={`/how-to/${g.slug}`} className="flex items-baseline justify-between gap-4 py-3 text-[15px] text-ink transition-colors hover:text-accent">
                    {g.h1}
                    <span className="readout shrink-0">{g.steps.length} steps</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
