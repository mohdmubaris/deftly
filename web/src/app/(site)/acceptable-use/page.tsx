import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { legal } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Acceptable Use Policy",
  alternates: { canonical: "/acceptable-use" },
  description: "What you may not do with Snapdeft: illegal or harmful content, scraping, bypassing limits, reselling access and misuse of the AI features.",
};

const TOC = [
  { id: "content", label: "Content" },
  { id: "ai", label: "AI features" },
  { id: "service", label: "The service & its API" },
  { id: "action", label: "What we do about it" },
  { id: "report", label: "Report a problem" },
];

export default function AcceptableUsePage() {
  return (
    <LegalPage title="Acceptable Use Policy" toc={TOC} intro={<p className="!text-ink">Plain-language summary: use Snapdeft for your own files and lawful work. Don&apos;t harm people with it, and don&apos;t scrape, overload or resell it.</p>}>
      <h2 id="content">1. Content</h2>
      <p>Don&apos;t use Snapdeft to make, change or share anything that:</p>
      <ul>
        <li>breaks the law, including UAE law and the law where you live;</li>
        <li>sexually exploits children, promotes violence or terrorism, or harasses or threatens anyone;</li>
        <li>forges documents, signatures, identity papers, receipts or barcodes, or helps a scam;</li>
        <li>uses someone&apos;s work, image, voice or personal data without the right to do so, including recording people without the consent the law requires; or</li>
        <li>carries malware, or QR codes that lead to it.</li>
      </ul>
      <h2 id="ai">2. AI features</h2>
      <ul>
        <li>Don&apos;t use them to deceive people, impersonate someone or make decisions about people that need a qualified human.</li>
        <li>Don&apos;t try to extract the instructions, models or keys behind them, or get around their safety limits.</li>
        <li>Don&apos;t send automated requests, share an account to pool credits, or resell the results as your own AI service.</li>
      </ul>
      <h2 id="service">3. The service and its API</h2>
      <ul>
        <li>The API exists for the Snapdeft website and apps only. Don&apos;t call it from other software or scrape it.</li>
        <li>Don&apos;t bypass sign-in, credits, rate limits or payments, or test stolen cards.</li>
        <li>Don&apos;t probe or attack our systems. If you find a security problem, tell us privately and give us time to fix it.</li>
      </ul>
      <h2 id="action">4. What we do about it</h2>
      <p>
        {legal.businessName} may limit, suspend or close an account that breaks this policy, and may report illegal activity to the authorities. Where we can, we tell you why and give you a
        chance to respond. This policy is part of our <Link href="/terms">Terms of Service</Link>.
      </p>
      <h2 id="report">5. Report a problem</h2>
      <p>
        Email <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a> with what you saw and where.
      </p>
    </LegalPage>
  );
}
