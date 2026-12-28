import type { Metadata } from "next";
import { Suspense } from "react";
import { Unsubscribe } from "@/components/site/unsubscribe";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default function UnsubscribePage() {
  return (
    <div className="wrap py-20">
      <div className="mx-auto max-w-md">
        <Suspense fallback={<div className="skeleton h-40" />}>
          <Unsubscribe />
        </Suspense>
      </div>
    </div>
  );
}
