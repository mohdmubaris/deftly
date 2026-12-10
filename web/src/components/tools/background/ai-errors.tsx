"use client";
import Link from "next/link";
import { toast } from "sonner";
import { ApiClientError } from "@/lib/client/api";

export const isRateLimited = (e: unknown) => e instanceof ApiClientError && (e.code === "rate_limited" || e.status === 429);

/** Friendly toast for AI failures; the daily-credits case gets its own message with a Plus link. */
export function aiErrorToast(e: unknown, description?: string) {
  if (isRateLimited(e)) {
    toast.error(
      <span>
        You&apos;ve used today&apos;s free AI credits 😅 — they reset at midnight UTC, or get more with{" "}
        <Link href="/pricing" className="font-semibold text-accent underline underline-offset-2">
          Plus
        </Link>
        .
      </span>,
      { description },
    );
    return;
  }
  toast.error(e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.", { description });
}
