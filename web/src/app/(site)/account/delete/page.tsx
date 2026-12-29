import type { Metadata } from "next";
import { DeleteAccount } from "@/components/account/delete-account";

export const metadata: Metadata = {
  title: "Delete your account",
  description: "How to permanently delete your Snapdeft account on the web, iPhone or Android.",
};

export default function DeleteAccountPage() {
  return (
    <div className="wrap py-10 [&>*]:max-w-2xl">
      <h1 className="text-[28px] font-medium tracking-[-0.02em] text-ink sm:text-4xl">Delete your account</h1>
      <p className="mb-6 mt-1 text-ink-2">You can delete your Snapdeft account at any time.</p>
      <DeleteAccount />
    </div>
  );
}
