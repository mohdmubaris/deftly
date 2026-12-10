import type { Metadata } from "next";
import { DeleteAccount } from "@/components/account/delete-account";

export const metadata: Metadata = {
  title: "Delete your account",
  description: "How to permanently delete your Deftly account on the web, iPhone or Android.",
};

export default function DeleteAccountPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Delete your account</h1>
      <p className="mb-6 mt-1 text-ink-2">You can delete your Deftly account at any time.</p>
      <DeleteAccount />
    </div>
  );
}
