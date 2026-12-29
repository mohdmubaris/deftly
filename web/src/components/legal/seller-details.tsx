import Link from "next/link";
import { DIGITAL_DELIVERY, sellerRows, type Seller } from "@/lib/legal";
import { cn } from "@/lib/utils/cn";

/** Label/value list used on receipts and the About page. */
export function DetailRows({ rows, className }: { rows: [string, string][]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-line text-sm", className)}>
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 py-3 sm:grid-cols-[180px_1fr] sm:gap-4">
          <dt className="text-ink-3">{k}</dt>
          <dd className="break-words text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const SellerRows = ({ seller, className }: { seller?: Seller; className?: string }) => <DetailRows rows={sellerRows(seller)} className={className} />;

/** Who you are paying, shown next to every button that starts a checkout. */
export function SellerNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-[13px] leading-5 text-ink-3", className)} data-testid="seller-note">
      {sellerRows().map(([k, v]) => `${k}: ${v}`).join(" · ")}. {DIGITAL_DELIVERY}{" "}
      Prices are in US dollars (USD), card payments are processed securely by Stripe, and plans renew until you cancel. By paying you agree to the{" "}
      <Link href="/terms" className="underline underline-offset-2 hover:text-ink">Terms</Link>,{" "}
      <Link href="/refunds" className="underline underline-offset-2 hover:text-ink">Refund Policy</Link> and{" "}
      <Link href="/privacy" className="underline underline-offset-2 hover:text-ink">Privacy Policy</Link>. More about{" "}
      <Link href="/payments" className="underline underline-offset-2 hover:text-ink">payments and delivery</Link>.
    </p>
  );
}
