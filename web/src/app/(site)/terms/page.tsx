import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { legal, legalAddress, licenseFull } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "The terms for using the Snapdeft website and apps.",
  alternates: { canonical: "/terms" },
};

const TOC = [
  { id: "agreement", label: "Agreement" },
  { id: "service", label: "The Service" },
  { id: "accounts", label: "Accounts" },
  { id: "content", label: "Your content" },
  { id: "storage", label: "Storage is your responsibility" },
  { id: "ai", label: "AI features" },
  { id: "use", label: "Acceptable use" },
  { id: "fair", label: "Fair use & limits" },
  { id: "third", label: "Third-party services" },
  { id: "stores", label: "App Store & Google Play" },
  { id: "billing", label: "Paid plans & AI credits" },
  { id: "ip", label: "Our intellectual property" },
  { id: "changes", label: "Changes & availability" },
  { id: "termination", label: "Termination" },
  { id: "disclaimers", label: "Disclaimers" },
  { id: "liability", label: "Limitation of liability" },
  { id: "indemnity", label: "Indemnity" },
  { id: "law", label: "Governing law" },
  { id: "contact", label: "Contact" },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      toc={TOC}
      intro={
        <p className="!text-ink">
          Plain-language summary: use Snapdeft for lawful things, you own your files and you&apos;re responsible for keeping copies, AI results can be wrong so check them, and you can
          stop using Snapdeft or delete your account at any time. The full terms below are what apply.
        </p>
      }
    >
      <h2 id="agreement">1. Agreement</h2>
      <p>
        These Terms are an agreement between you and {legal.businessName} (&ldquo;Snapdeft&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) for the Snapdeft website, iPhone app and Android
        app (the &ldquo;Service&rdquo;). By using the Service you agree to these Terms and to our <Link href="/privacy">Privacy Policy</Link>. If you don&apos;t agree, please
        don&apos;t use the Service. You must be at least 13 years old (or the minimum age in your country) to create an account; if you are under 18, you confirm a parent or
        guardian has agreed to these Terms.
      </p>
      <p>
        Snapdeft is a product name. The legal operator, service provider and billing entity is {legal.businessName}, a {legal.legalForm.toLowerCase()} owned by {legal.owner},
        operating under {licenseFull} in {legalAddress}.
      </p>

      <h2 id="service">2. The Service</h2>
      <p>
        Snapdeft provides everyday utilities: document scanning and PDF tools, QR and barcode tools, background removal, file and video compression, voice recording with
        transcription, and image conversion. Many tools run entirely on your device. Some optional features use AI services and require an account. Tools that run
        on your device are free; paid plans add AI features and credits. A desktop app for Windows and Mac is planned; features and dates may change.
      </p>

      <h2 id="accounts">3. Accounts</h2>
      <p>
        You can create an account with Sign in with Apple, Google, or an email and password. Keep your sign-in details secure and tell us at{" "}
        <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a> if you think your account has been misused. You are responsible for activity under your account. You can
        delete your account at any time (see <Link href="/account/delete">Delete your account</Link>).
      </p>

      <h2 id="content">4. Your content</h2>
      <p>
        You keep all rights to the files, text, images and recordings you use with Snapdeft (&ldquo;Your Content&rdquo;). When you use an AI feature, you give us and our service
        providers a limited permission to process the content you select solely to provide that feature to you; we do not store it afterwards. You confirm you have the rights
        and any permissions needed to use Your Content with the Service — including the consent of people you record or whose personal information appears in your documents,
        where the law requires it.
      </p>

      <h2 id="storage">5. Storage is your responsibility</h2>
      <p>
        Snapdeft does not keep copies of your files. They are saved on your device, in your own iCloud Drive (iPhone), in a location you choose (Android), or — on the website — in
        your Downloads folder and, if you choose, in your browser&apos;s local storage. <strong>Clearing your browser data, uninstalling an app, resetting a device or removing
        files from iCloud will delete them, and we cannot recover them.</strong> Please keep backups of anything important.
      </p>

      <h2 id="ai">6. AI features</h2>
      <ul>
        <li>AI output (answers, extracted text, form suggestions, transcripts, speaker labels, summaries, action items and generated images) may be inaccurate or incomplete. Review it before relying on it.</li>
        <li>AI output is not legal, medical, financial or other professional advice.</li>
        <li>Price-check results come from third-party sources and may be out of date or incorrect; prices are not offers from Snapdeft.</li>
        <li>You must not use AI features to create unlawful, harmful, deceptive or infringing content, or in ways that break our providers&apos; usage policies.</li>
        <li>To the extent we have any rights in AI output created for you, we assign them to you, subject to these Terms.</li>
      </ul>

      <h2 id="use">7. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>break any law or anyone else&apos;s rights, including copyright, privacy and data-protection rights;</li>
        <li>process content you have no right to use, or record people without consent where consent is required;</li>
        <li>use the Service to create forged, fraudulent or misleading documents or signatures, or to impersonate anyone;</li>
        <li>upload malware, or try to access accounts, systems or data you aren&apos;t authorised to access;</li>
        <li>overload, scrape, reverse-engineer or interfere with the Service, or get around usage limits or security measures;</li>
        <li>resell the Service or its API without our written permission.</li>
      </ul>

      <h2 id="fair">8. Fair use and limits</h2>
      <p>
        To keep the Service available for everyone, we may set limits such as a daily number of AI requests or a maximum upload size, and we may change them. If you reach a
        limit, the feature will tell you when it resets.
      </p>

      <h2 id="third">9. Third-party services</h2>
      <p>
        The Service relies on third-party services, such as Apple iCloud, Sign in with Apple, Google Sign-In and Firebase, and AI and data providers listed in our Privacy Policy.
        Your use of those services may be governed by their own terms. We are not responsible for third-party services, websites or content linked from the Service.
      </p>

      <h2 id="stores">10. App Store and Google Play</h2>
      <p>
        If you download an app from the Apple App Store, you acknowledge that these Terms are between you and us, not Apple; Apple is not responsible for the app or its content,
        has no obligation to provide maintenance or support, and is not responsible for any claims relating to the app (including product-liability, legal-compliance or
        intellectual-property claims). If the app fails to conform to any applicable warranty, you may notify Apple for a refund of any purchase price (if any); to the maximum
        extent permitted by law, Apple has no other warranty obligation. Apple and its subsidiaries are third-party beneficiaries of these Terms and may enforce them against
        you. You confirm you are not located in a country subject to a U.S. Government embargo or listed on any U.S. Government list of prohibited or restricted parties. Your
        use of the Android app is also subject to Google Play&apos;s terms.
      </p>

      <h2 id="billing">11. Paid plans and AI credits</h2>
      <p>
        Every tool that runs on your device is free. Plus and Pro add AI credits and AI features. Prices are shown before you pay, and tax is added or included as the checkout
        shows. Subscriptions renew at the end of each month or year until you cancel. You can cancel at any time where you subscribed: your Account page, your Apple subscriptions or
        Google Play. You keep the plan until the end of the period you paid for.
      </p>
      <p>
        Plan credits refill each month and don&apos;t carry over. Credits from a credit pack don&apos;t expire while your account is open. Credits have no cash value and can&apos;t be
        transferred. Deleting your account ends your credits, but doesn&apos;t cancel a subscription bought through Apple or Google, so cancel that first.
      </p>
      <p>
        <strong>Delivery.</strong> Paid plans and AI credits are digital services. They are delivered online, to your Snapdeft account, immediately after your payment is confirmed.
      </p>
      <p>
        <strong>Who bills you.</strong> Plans and credits are sold by {legal.businessName}. Payments on the website are processed by Stripe; your card details go to Stripe and are never stored by us. Payments in the apps are collected by Apple or Google, and refunds for them follow their policies. Every payment
        has a receipt in your account. Our <Link href="/payments">Payments, Billing and Delivery</Link> page and our <Link href="/refunds">Refund and Cancellation Policy</Link> are part of these Terms, as is the <Link href="/acceptable-use">Acceptable Use Policy</Link>. Nothing here limits the refund or
        withdrawal rights the law gives you.
      </p>

      <h2 id="ip">12. Our intellectual property</h2>
      <p>
        The Service, including its software, design, the Snapdeft name and logo, is owned by us or our licensors. We give you a personal, non-exclusive, non-transferable, revocable
        licence to use the Service in line with these Terms. Open-source components are licensed under their own licences.
      </p>

      <h2 id="changes">13. Changes and availability</h2>
      <p>
        We may improve, change, suspend or discontinue features at any time. We try to keep the Service available but don&apos;t guarantee it will always be uninterrupted or
        error-free. We may update these Terms; if a change is significant we will tell you in the app or by email before it takes effect. Continuing to use the Service after that
        means you accept the updated Terms.
      </p>

      <h2 id="termination">14. Termination</h2>
      <p>
        You can stop using the Service and delete your account at any time. We may suspend or close accounts that seriously or repeatedly break these Terms, or where required by
        law, and will tell you where appropriate. Sections that by their nature should continue (such as 4, 5, 14–17) survive termination.
      </p>

      <h2 id="disclaimers">15. Disclaimers</h2>
      <p>
        The Service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. To the fullest extent permitted by law, we disclaim all warranties, express or implied,
        including merchantability, fitness for a particular purpose and non-infringement. We don&apos;t warrant that results (including compression sizes, conversions, text
        recognition or AI output) will meet your requirements. Nothing in these Terms limits rights you have under consumer-protection laws that cannot be excluded.
      </p>

      <h2 id="liability">16. Limitation of liability</h2>
      <p>
        To the fullest extent permitted by law, we will not be liable for any indirect, incidental, special, consequential or punitive damages, or for loss of data, files,
        profits or goodwill, arising from your use of the Service — including loss of files stored on your device, in iCloud or in your browser. Our total liability for any claim
        relating to the Service is limited to the greater of the amount you paid us in the 12 months before the claim (if any) or USD 50. Nothing limits liability that cannot be
        limited by law, such as for fraud or for death or personal injury caused by negligence.
      </p>

      <h2 id="indemnity">17. Indemnity</h2>
      <p>
        If you use the Service in breach of these Terms or the law, you agree to cover reasonable losses and costs (including legal fees) we incur because of claims by third
        parties arising from that use, to the extent permitted by law.
      </p>

      <h2 id="law">18. Governing law and disputes</h2>
      <p>
        These Terms are governed by {legal.governingLaw}. Before starting any formal dispute, please contact us so we can try to resolve it informally. Subject to any mandatory
        rights you have as a consumer where you live, {legal.courts}, have jurisdiction.
      </p>

      <h2 id="contact">19. Contact</h2>
      <p>
        {legal.businessName} ({legal.legalForm}), owned by {legal.owner}, {licenseFull}, {legalAddress}. Email: <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>.
      </p>
    </LegalPage>
  );
}
