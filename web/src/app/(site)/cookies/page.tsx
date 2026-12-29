import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { legal } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Cookie Policy",
  alternates: { canonical: "/cookies" },
  description: "Snapdeft uses no advertising or analytics cookies. See what is kept in your browser, why, and how to delete it.",
};

const TOC = [
  { id: "short", label: "The short version" },
  { id: "browser", label: "What stays in your browser" },
  { id: "others", label: "Sign-in and payment pages" },
  { id: "control", label: "How to delete it" },
  { id: "contact", label: "Contact" },
];

export default function CookiesPage() {
  return (
    <LegalPage title="Cookie Policy" toc={TOC} intro={<p className="!text-ink">Plain-language summary: we don&apos;t use advertising or analytics cookies. We keep a few settings, and any files you choose to keep, in your own browser.</p>}>
      <h2 id="short">1. The short version</h2>
      <p>
        This website, operated by {legal.businessName}, doesn&apos;t use cookies to advertise to you, to follow you to other websites or to measure visits. Because there is nothing optional to
        agree to, we don&apos;t show a cookie banner.
      </p>
      <h2 id="browser">2. What stays in your browser</h2>
      <table>
        <thead>
          <tr>
            <th>What</th>
            <th>Why</th>
            <th>How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Theme, colour and other preferences (local storage)</td>
            <td>So the site looks the way you set it</td>
            <td>Until you clear it</td>
          </tr>
          <tr>
            <td>Sign-in session (IndexedDB or local storage)</td>
            <td>To keep you signed in</td>
            <td>Until you sign out or clear it</td>
          </tr>
          <tr>
            <td>Files, notes, recordings and code history you keep (IndexedDB)</td>
            <td>So your results are there next time</td>
            <td>Until you delete them</td>
          </tr>
          <tr>
            <td>A random visit number (session storage)</td>
            <td>Anonymous visit totals, with no personal data</td>
            <td>Until you close the tab</td>
          </tr>
        </tbody>
      </table>
      <h2 id="others">3. Sign-in and payment pages</h2>
      <p>
        If you sign in with Google or Apple, or pay through Stripe, you use a page run by that company. It may set its own cookies for security and fraud prevention under its own policy, such
        as the <a href="https://stripe.com/legal/cookies-policy">Stripe Cookies Policy</a>.
      </p>
      <h2 id="control">4. How to delete it</h2>
      <p>
        Use &ldquo;Delete all browser data&rdquo; in your <Link href="/account">Account</Link>, or clear this site&apos;s data in your browser settings. Clearing it signs you out and removes files you kept in
        this browser.
      </p>
      <h2 id="contact">5. Contact</h2>
      <p>
        Questions: <a href={`mailto:${site.privacyEmail}`}>{site.privacyEmail}</a>. More detail is in our <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </LegalPage>
  );
}
