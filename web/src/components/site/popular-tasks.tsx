import { ArrowRight } from "lucide-react";
import Link from "next/link";

/**
 * Crawlable, genuinely useful links to the most-searched jobs. The /convert/* pages come from
 * src/lib/seo/convert-pairs.ts (each has its own steps and FAQ).
 */
const CONVERT = [
  ["heic-to-jpg", "HEIC to JPG"], ["webp-to-jpg", "WebP to JPG"], ["png-to-jpg", "PNG to JPG"], ["jpg-to-pdf", "JPG to PDF"],
  ["pdf-to-jpg", "PDF to JPG"], ["avif-to-jpg", "AVIF to JPG"], ["jpg-to-avif", "JPG to AVIF"], ["png-to-svg", "PNG to SVG"],
  ["svg-to-png", "SVG to PNG"], ["png-to-ico", "PNG to ICO"], ["jpg-to-webp", "JPG to WebP"], ["tiff-to-jpg", "TIFF to JPG"],
] as const;

const TASKS = [
  { href: "/tools/compressor", label: "Compress a video for WhatsApp", text: "Get any clip under 16 MB without uploading it" },
  { href: "/tools/pdf-scanner", label: "Scan documents with your phone", text: "Turn photos of pages into one clean, searchable PDF" },
  { href: "/tools/pdf-editor", label: "Sign a PDF online", text: "Draw or type your signature and send the file back" },
  { href: "/tools/background-remover", label: "Remove a photo background", text: "Transparent PNG or a white product backdrop, free" },
  { href: "/tools/qr-barcode", label: "Make a Wi-Fi QR code", text: "Guests scan once and they're connected" },
  { href: "/tools/compressor", label: "Reduce PDF file size", text: "Shrink scans and reports to fit email limits" },
  { href: "/tools/notes", label: "Turn voice notes into to-dos", text: "Record a thought and get a checklist with reminders" },
  { href: "/tools/voice-recorder", label: "Record meeting notes", text: "Transcripts, summaries and action items" },
];

export function PopularTasks() {
  return (
    <section className="lazy-section border-t border-line" aria-labelledby="popular-tasks">
      <div className="wrap grid gap-12 py-20 sm:py-24 lg:grid-cols-[1fr_1.6fr]">
        <div className="reveal">
          <p className="mb-3 flex items-center gap-2.5 text-sm font-medium text-accent">
            <span className="anim-rule h-0.5 w-6 rounded-full bg-accent" aria-hidden />
            Popular
          </p>
          <h2 id="popular-tasks" className="text-balance text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-ink sm:text-[40px] sm:leading-[1.1]">
            Free online file tools for everyday jobs
          </h2>
          <p className="mt-4 max-w-md text-[17px] leading-7 text-ink-2">
            Snapdeft is a free PDF scanner, image converter, video compressor, background remover, QR code generator and voice recorder that works in
            your browser and on iPhone and Android. Files are processed on your device, so there is no upload queue and nothing to delete afterwards.
          </p>
        </div>
        <div>
          <h3 className="text-sm text-ink-3">Convert images</h3>
          <ul className="reveal-children mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {CONVERT.map(([slug, label]) => (
              <li key={slug}>
                <Link href={`/convert/${slug}`} className="group flex h-10 items-center justify-between rounded-[14px] border border-line bg-surface px-3 text-sm text-ink transition-colors hover:border-accent">
                  {label}
                  <ArrowRight className="h-3.5 w-3.5 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
          <h3 className="mt-10 text-sm text-ink-3">Common tasks</h3>
          <ul className="reveal-children mt-3 grid gap-x-8 sm:grid-cols-2">
            {TASKS.map((t) => (
              <li key={t.label} className="border-b border-line">
                <Link href={t.href} className="group flex items-center justify-between gap-4 py-4">
                  <span>
                    <span className="block text-[15px] text-ink">{t.label}</span>
                    <span className="block text-[13px] text-ink-3">{t.text}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100" strokeWidth={1.75} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
