import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { Aurora } from "@/components/site/aurora";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };

export default function Page() {
  return (
    <section className="relative px-5 py-14 sm:py-20">
      <Aurora className="opacity-70" />
      <AuthForm mode="sign-up" />
    </section>
  );
}
