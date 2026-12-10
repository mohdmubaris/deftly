"use client";
import Link from "next/link";
import { toast } from "sonner";
import { ApiClientError } from "@/lib/client/api";
import { haptic } from "@/lib/client/haptics";

/** Friendly toast for AI/API failures, with the daily-credits message when the quota is used up. */
export function aiErrorToast(e: unknown) {
  if ((e as Error)?.name === "AbortError") return;
  haptic("error");
  if (e instanceof ApiClientError && e.code === "rate_limited") {
    toast.error(
      <span>
        You&apos;ve used today&apos;s free AI credits 😅 — they reset at midnight UTC, or get more with{" "}
        <Link href="/pricing" className="font-semibold text-accent underline underline-offset-2">
          Plus
        </Link>
        .
      </span>,
    );
    return;
  }
  toast.error(e instanceof ApiClientError ? e.message : "Something went wrong. Please try again.");
}
