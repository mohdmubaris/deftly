import type { Metadata } from "next";
import { PopularTasks } from "@/components/site/popular-tasks";
import { ToolCard } from "@/components/site/tool-card";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "Free online file tools — PDF scanner, image converter, compressor",
  description:
    "Free PDF scanner and editor, image converter (HEIC, AVIF, WebP, PNG, SVG, PDF), video and PDF compressor, background remover, QR code maker, voice recorder and notes. Runs in your browser — files are never uploaded or stored.",
  alternates: { canonical: "/tools" },
};

export default function ToolsPage() {
  return (
    <>
      <section className="wrap pb-12 pt-5 sm:pb-16 sm:pt-14">
        <p className="text-sm font-medium text-accent">All tools</p>
        <h1 className="mt-3 max-w-3xl text-balance text-[30px] font-medium leading-[1.08] tracking-[-0.03em] text-ink sm:text-[52px]">Free file tools that run on your device</h1>
        <p className="mt-4 max-w-2xl text-[17px] leading-7 text-ink-2">
          Pick a tool, drop a file, save the result. Everything works in your browser and in the iPhone and Android apps, and your files are never stored on our servers.
        </p>
        <div className="reveal-children mt-7 grid grid-cols-2 sm:mt-10 gap-3 sm:gap-4 lg:grid-cols-4">
          {TOOLS.map((t) => (
            <ToolCard key={t.id} tool={t} />
          ))}
        </div>
      </section>
      <PopularTasks />
    </>
  );
}
