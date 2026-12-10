import Link from "next/link";
import { site } from "@/lib/site";
import { TOOLS } from "@/lib/tools";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-surface sm:mt-24">
      <div className="wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm leading-relaxed text-ink-2">File tools that run on your device. Your files stay on your phone, in your own cloud or in your browser, never on our servers.</p>
        </div>
        <FooterCol title="Tools" links={TOOLS.map((t) => ({ href: `/tools/${t.slug}`, label: t.name }))} />
        <FooterCol
          title="Deftly"
          links={[
            { href: "/download", label: "iPhone and Android apps" },
            { href: "/tools", label: "All tools" },
            { href: "/library", label: "My files (this browser)" },
            { href: "/account", label: "Account" },
          ]}
        />
        <FooterCol
          title="Legal"
          links={[
            { href: "/privacy", label: "Privacy Policy" },
            { href: "/terms", label: "Terms of Service" },
            { href: "/account/delete", label: "Delete your account" },
            { href: `mailto:${site.supportEmail}`, label: "Contact support" },
          ]}
        />
      </div>
      <div className="border-t border-line">
        <p className="wrap py-6 text-xs text-ink-3">
          © {2026} {site.legalEntity}. Apple and the Apple logo are trademarks of Apple Inc. Google Play is a trademark of Google LLC.
        </p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <p className="mb-3 text-[13px] text-ink-3">{title}</p>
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
