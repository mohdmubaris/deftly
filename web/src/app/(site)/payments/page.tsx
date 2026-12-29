import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal/legal-page";
import { SellerRows } from "@/components/legal/seller-details";
import { legal, licenseFull } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Payments, Billing and Delivery",
  alternates: { canonical: "/payments" },
  description: "Who you pay for Snapdeft, the currency, how renewals work, how card details are protected by Stripe and how digital plans are delivered.",
};

const TOC = [
  { id: "seller", label: "Who you pay" },
  { id: "products", label: "What we sell" },
  { id: "prices", label: "Prices, currency & tax" },
  { id: "renewal", label: "Automatic renewal" },
  { id: "delivery", label: "Digital delivery" },
  { id: "security", label: "Payment security" },
  { id: "promotions", label: "Promotions" },
  { id: "disputes", label: "Billing problems" },
  { id: "restrictions", label: "Legal restrictions" },
];

export default function PaymentsPage() {
  return (
    <LegalPage
      title="Payments, Billing and Delivery"
      toc={TOC}
      intro={
        <p className="!text-ink">
          Plain-language summary: you pay {legal.businessName} through Stripe, in US dollars. Plans renew until you cancel. Everything we sell is digital and is added to your account as
          soon as the payment is confirmed. We never see your card number.
        </p>
      }
    >
      <h2 id="seller">1. Who you pay</h2>
      <p>
        {legal.brand} is the product. The merchant and billing entity is {legal.businessName}, a {legal.legalForm.toLowerCase()} owned by {legal.owner}, operating under {licenseFull}.
      </p>
      <SellerRows className="mt-4 rounded-[24px] border border-line px-5" />

      <h2 id="products">2. What we sell</h2>
      <ul>
        <li>Snapdeft Plus and Snapdeft Pro: monthly or yearly subscriptions that add AI features and a set number of AI credits each month.</li>
        <li>AI credit packs, when offered: a one-off purchase of extra credits.</li>
      </ul>
      <p>
        What each plan includes is listed on the <Link href="/pricing">Pricing</Link> page. The tools that run on your device are free and don&apos;t need a plan.
      </p>

      <h2 id="prices">3. Prices, currency and tax</h2>
      <p>
        Prices on this website are in US dollars (USD). Your bank may convert the amount and may add its own fee. Any tax that applies is shown at checkout before you pay. Price changes
        never affect a period you have already paid for, and we tell subscribers before a new price applies to a renewal.
      </p>

      <h2 id="renewal">4. Automatic renewal</h2>
      <p>
        Subscriptions renew automatically at the end of each month or year, using the payment method you saved, until you cancel. You can cancel at any time in your{" "}
        <Link href="/account">Account</Link>. The plan then stays active until the end of the period you paid for. See the <Link href="/refunds">Refund and Cancellation Policy</Link>.
      </p>

      <h2 id="delivery">5. Digital delivery</h2>
      <p>
        Plans and AI credits are digital services. They are delivered online, to the Snapdeft account you were signed in to, immediately after your payment is confirmed. We don&apos;t sell or
        send physical goods. A receipt for each payment appears in your <Link href="/account">Account</Link>.
      </p>

      <h2 id="security">6. Payment security</h2>
      <p>
        Website payments are processed by <a href="https://stripe.com">Stripe</a>, which is certified as a PCI Service Provider Level 1. You enter your card on Stripe&apos;s own page over an
        encrypted connection. Your card number and security code go to Stripe and are never sent to, or stored by, Snapdeft. The payment methods available to you are shown at checkout.
      </p>

      <h2 id="promotions">7. Promotions</h2>
      <p>
        A promotion code applies only to the plan, period and dates stated with it, can&apos;t be exchanged for cash and may be limited to one use per person. Unless the offer says otherwise,
        a subscription renews at the normal price shown on the Pricing page.
      </p>

      <h2 id="disputes">8. Billing problems</h2>
      <p>
        If you don&apos;t recognise a charge or something looks wrong, email <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a> with your receipt number. We can usually sort it out faster
        than a bank dispute, and contacting us doesn&apos;t take away your right to raise one.
      </p>

      <h2 id="restrictions">9. Legal restrictions</h2>
      <p>
        You may not buy or use Snapdeft where that would break the law, including UAE law and any trade sanctions or export rules that apply to you or to us. You must be old enough to make a
        binding contract, or have a parent or guardian&apos;s permission. This page is governed by {legal.governingLaw} and is part of our <Link href="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
