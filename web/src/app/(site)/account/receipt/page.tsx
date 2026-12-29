import type { Metadata } from "next";
import { Suspense } from "react";
import { ReceiptView } from "@/components/account/receipts";

export const metadata: Metadata = { title: "Payment receipt", robots: { index: false } };

export default function ReceiptPage() {
  return (
    <div className="wrap py-10">
      <div className="mx-auto max-w-2xl">
        <Suspense fallback={<div className="skeleton h-96" />}>
          <ReceiptView />
        </Suspense>
      </div>
    </div>
  );
}
