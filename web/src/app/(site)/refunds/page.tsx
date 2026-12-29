import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SellerRows } from "@/components/legal/seller-details";
import { legal, licenseFull } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Refund and Cancellation Policy",
  alternates: { canonical: "/refunds" },
  description: "How to cancel a Snapdeft plan, when a payment is refunded and how paid plans and AI credits are delivered online.",
};

const TOC = [
  { id: "seller", label: "Who you pay" },
  { id: "delivery", label: "Delivery" },
  { id: "cancel", label: "Cancelling a plan" },
  { id: "refunds", label: "Refunds" },
  { id: "stores", label: "App Store and Google Play" },
  { id: "ask", label: "How to ask" },
  { id: "law", label: "Governing law" },
];

export default function RefundsPage() {
  const mail = <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
  return (
    <LegalPage
      title="Refund and Cancellation Policy"
      toc={TOC}
      intro={
        <p className="!text-ink">
          Plain-language summary: cancel whenever you like and keep the plan until the period you paid for ends. If you were charged by mistake or something you paid for
          didn&apos;t work, write to us and we will look into a refund.
        </p>
      }
    >
      <h2 id="seller">1. Who you pay</h2>
      <p>
        Snapdeft plans and AI credits are sold and billed by {legal.businessName}, a {legal.legalForm.toLowerCase()} owned by {legal.owner} under {licenseFull}.
      </p>
      <SellerRows className="mt-4 rounded-[24px] border border-line px-5" />

      <h2 id="delivery">2. Delivery</h2>
      <p>
        Paid Snapdeft plans and AI credits are digital services. They are delivered online, to your Snapdeft account, immediately after your payment is confirmed. There is nothing to
        wait for and nothing to collect. If your plan or credits don&apos;t appear within a few minutes, refresh your <Link href="/account">Account</Link> page, then contact us.
      </p>

      <h2 id="cancel">3. Cancelling a plan</h2>
      <p>
        You can cancel at any time where you subscribed: your <Link href="/account">Account</Link> page for plans bought on this website, your Apple subscriptions, or Google Play.
        Cancelling stops the next renewal. You keep the plan until the end of the period you already paid for. Deleting your Snapdeft account doesn&apos;t cancel a subscription
        bought through Apple or Google, so cancel that first.
      </p>

      <h2 id="refunds">4. Refunds for purchases on this website</h2>
      <p>We refund a payment when:</p>
      <ul>
        <li>you were charged twice, or charged the wrong amount;</li>
        <li>you paid but the plan or credits were never added to your account and we can&apos;t fix it;</li>
        <li>a paid feature doesn&apos;t work as described and we can&apos;t fix it; or</li>
        <li>the law gives you a right to a refund.</li>
      </ul>
      <p>
        For anything else, including a renewal you forgot to cancel, ask us and we will consider it, taking into account how much of the plan or credits you have used. Credits that have
        already been spent are normally not refunded unless the feature failed. Refunds go back to the payment method you used; how long that takes depends on your bank or
        card provider. Nothing in this policy limits your rights under UAE consumer-protection law or the consumer law where you live.
      </p>

      <h2 id="stores">5. App Store and Google Play purchases</h2>
      <p>
        Apple and Google take these payments and decide on refunds under their own policies. Ask Apple at <a href="https://reportaproblem.apple.com">reportaproblem.apple.com</a>, or ask Google
        from your order history in Google Play.
      </p>

      <h2 id="ask">6. How to ask</h2>
      <p>
        Email {mail} from the address on your Snapdeft account with the receipt number (it starts with SNP) or the transaction ID. Both are on the receipt in your{" "}
        <Link href="/account">Account</Link>.
      </p>

      <h2 id="law">7. Governing law</h2>
      <p>
        This policy is governed by {legal.governingLaw}, and is part of our <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
