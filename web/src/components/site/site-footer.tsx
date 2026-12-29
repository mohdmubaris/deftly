import Link from "next/link";
import { LEGAL_PAGES, operatorLine } from "@/lib/legal";
import { site } from "@/lib/site";
import { TOOLS } from "@/lib/tools";
import { Logo } from "./logo";
import { NewsletterForm } from "./newsletter-form";

export function SiteFooter() {
  return (
    <footer className="mt-14 max-md:pb-[calc(6rem+env(safe-area-inset-bottom))] border-t-[3px] border-accent bg-surface sm:mt-24">
      <div className="wrap grid items-center gap-6 border-b border-line py-10 lg:grid-cols-[1fr_auto]">
        <div>
          <h2 className="text-lg font-medium text-ink">New tools and file tips by email</h2>
          <p className="mt-1 text-sm text-ink-2">How to get photos, PDFs and recordings into the format you need.</p>
        </div>
        <NewsletterForm />
      </div>
      <div className="wrap grid grid-cols-2 gap-10 py-14 max-sm:hidden sm:grid-cols-3 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
        <div className="col-span-full space-y-3 lg:col-span-1">
          <Logo />
          <p className="max-w-xs text-sm leading-relaxed text-ink-2">File tools that run on your device. Your files stay on your phone, in your own cloud or in your browser, never on our servers.</p>
        </div>
        <FooterCol title="Tools" links={TOOLS.map((t) => ({ href: `/tools/${t.slug}`, label: t.name }))} />
        <FooterCol
          title="Learn"
          links={[
            { href: "/blog", label: "Blog" },
            { href: "/how-to", label: "How-to guides" },
            { href: "/convert", label: "File converters" },
            { href: "/for", label: "Who it's for" },
            { href: "/convert/heic-to-jpg", label: "HEIC to JPG" },
            { href: "/convert/jpg-to-pdf", label: "JPG to PDF" },
            { href: "/how-to/sign-a-pdf-online", label: "Sign a PDF" },
            { href: "/how-to/compress-video-for-whatsapp", label: "Compress for WhatsApp" },
          ]}
        />
        <FooterCol
          title="Snapdeft"
          links={[
            { href: "/download", label: "iPhone and Android apps" },
            { href: "/boards", label: "Boards" },
            { href: "/tools", label: "All tools" },
            { href: "/pricing", label: "Pricing" },
            { href: "/library", label: "My files (this browser)" },
            { href: "/account", label: "Account" },
          ]}
        />
        <FooterCol
          title="Legal"
          links={[
            ...LEGAL_PAGES,
            { href: "/account/delete", label: "Delete your account" },
            { href: `mailto:${site.supportEmail}`, label: "Contact support" },
          ]}
        />
      </div>
      {/* Phones: the tab bar covers navigation, so only the legal links stay here. */}
      <ul className="wrap flex flex-wrap gap-x-5 gap-y-3 py-6 sm:hidden">
        {[...LEGAL_PAGES, { href: `mailto:${site.supportEmail}`, label: "Contact support" }].map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="text-[13px] text-ink-2">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="border-t border-line">
        <p className="wrap pt-6 text-xs leading-5 text-ink-2" data-testid="operator-line">
          {operatorLine}
        </p>
        <p className="wrap pb-6 pt-1 text-xs leading-5 text-ink-3">
          Apple and the Apple logo are trademarks of Apple Inc. Google Play is a trademark of Google LLC.
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <p className="mb-3 text-[13px] font-medium text-accent">{title}</p>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="text-sm text-ink-2 transition-colors hover:text-ink">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
