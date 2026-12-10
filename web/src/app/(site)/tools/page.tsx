import type { Metadata } from "next";
import { Aurora } from "@/components/site/aurora";
import { PcSoonBadge } from "@/components/site/store-badges";
import { ToolCard } from "@/components/site/tool-card";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "All tools",
  description: "Scan & PDF, QR & barcode, background remover, file & video compressor, voice recorder with transcription, and image converter — free in your browser.",
};

export default function ToolsPage() {
  return (
    <section className="relative">
      <Aurora className="opacity-70" />
      <div className="mx-auto max-w-6xl px-5 pb-10 pt-14">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">All tools</p>
        <h1 className="mt-3 text-balance text-4xl font-extrabold tracking-[-0.04em] text-ink sm:text-6xl">
          Pick a tool. <span className="text-grad">Drop a file.</span> Done.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-2">Everything runs in your browser where possible. Files are never stored on our servers.</p>
        <div className="mt-6">
          <PcSoonBadge />
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((t, i) => (
            <ToolCard key={t.id} tool={t} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
