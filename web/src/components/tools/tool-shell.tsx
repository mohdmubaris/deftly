import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/seo/json-ld";
import { ToolReading } from "@/components/seo/tool-reading";
import { ToolIcon } from "@/components/site/tool-icon";
import { site } from "@/lib/site";
import { toolById, type ToolId } from "@/lib/tools";

/** Standard layout for every tool page: back link, icon, title, description, then the tool. */
export function ToolShell({ id, children }: { id: ToolId; children: ReactNode }) {
  const tool = toolById(id);
  return (
    <div className="relative">
      <JsonLd
        data={{
          "@type": "WebApplication",
          name: `${tool.name} by ${site.name}`,
          description: tool.description,
          url: `${site.url}/tools/${tool.slug}`,
          applicationCategory: "UtilitiesApplication",
          operatingSystem: "Any (web browser), iOS, Android",
          featureList: tool.highlights,
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <div className="wrap pb-10 pt-4 sm:pt-8">
        <Link href="/tools" className="hidden items-center gap-1 text-sm font-medium text-ink-2 hover:text-ink md:inline-flex">
          <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" /> All tools
        </Link>
        <div className="flex animate-rise items-start gap-3.5 md:mt-5 md:gap-4">
          <ToolIcon id={tool.id} size="lg" />
          <div>
            <h1 className="text-[24px] font-medium tracking-[-0.02em] text-ink sm:text-4xl">{tool.name}</h1>
            <p className="mt-1 max-w-2xl text-pretty text-[15px] leading-6 text-ink-2 sm:mt-1.5 sm:text-lg">{tool.description}</p>
          </div>
        </div>
        <div className="mt-5 sm:mt-8">{children}</div>
        <ToolReading slug={tool.slug} />
      </div>
    </div>
  );
}
