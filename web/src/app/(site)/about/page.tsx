import type { Metadata } from "next";
import Link from "next/link";
import { SellerRows } from "@/components/legal/seller-details";
import { LEGAL_PAGES, legal, licenseFull } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "About and contact",
  alternates: { canonical: "/about" },
  description: `Snapdeft makes file tools that run on your device. Operated by ${legal.businessName}, ${legal.location}. Contact support and see our license details.`,
};

export default function AboutPage() {
  const contact: [string, string, string][] = [
    ["Support and billing", site.supportEmail, `mailto:${site.supportEmail}`],
    ["Privacy", site.privacyEmail, `mailto:${site.privacyEmail}`],
    ...(legal.phone ? ([["Phone", legal.phone, `tel:${legal.phone.replace(/[^+\d]/g, "")}`]] as [string, string, string][]) : []),
  ];
  return (
    <div className="wrap py-16 sm:py-24">
      <h1 className="max-w-3xl text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">File tools that keep your files with you</h1>
      <p className="mt-5 max-w-2xl text-pretty text-[17px] leading-7 text-ink-2">
        Snapdeft scans, converts, compresses and signs files on your own phone or in your browser. Those tools are free. Optional AI features use credits, with some free every day and paid plans for
        people who need more.
      </p>
      <div className="mt-14 grid gap-4 lg:grid-cols-2">
        <section className="card p-6 sm:p-8">
          <h2 className="text-lg font-medium text-ink">Who runs Snapdeft</h2>
          <p className="mt-2 text-sm leading-6 text-ink-2">
            Snapdeft is a product of {legal.businessName}, which provides the service, bills for paid plans and is responsible for this website and the apps. It operates under {licenseFull}.
          </p>
          <SellerRows className="mt-4 border-t border-line" />
        </section>
        <section className="card p-6 sm:p-8">
          <h2 className="text-lg font-medium text-ink">Contact</h2>
          <dl className="mt-4 divide-y divide-line border-t border-line text-sm">
            {contact.map(([label, text, href]) => (
              <div key={label} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr] sm:gap-4">
                <dt className="text-ink-3">{label}</dt>
                <dd>
                  <a href={href} className="text-ink underline decoration-accent underline-offset-4">
                    {text}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm leading-6 text-ink-2">
            Policies:{" "}
            {LEGAL_PAGES.filter((p) => p.href !== "/about").map((p, i) => (
              <span key={p.href}>
                {i > 0 && ", "}
                <Link href={p.href} className="text-ink underline underline-offset-4">
                  {p.label}
                </Link>
              </span>
            ))}
          </p>
        </section>
      </div>
    </div>
  );
}
