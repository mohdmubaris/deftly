"use client";
import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";

/**
 * Wraps AI features: shows children only when the feature is switched on (admin settings)
 * and the user is signed in; otherwise a friendly explanation.
 */
export function SignInGate({ children, enabled, what = "this AI feature" }: { children: ReactNode; enabled?: boolean; what?: string }) {
  const { user, loading } = useAuth();
  const { loaded } = useConfig();
  if (loading || !loaded) return <LensLoader className="mx-auto my-8" />;
  if (enabled === false) {
    return (
      <div className="card p-6 text-center" data-testid="feature-unavailable">
        <Sparkles className="mx-auto h-6 w-6 text-ink-3" />
        <p className="mt-2 font-semibold text-ink">Coming soon</p>
        <p className="mt-1 text-sm text-ink-2">{what[0].toUpperCase() + what.slice(1)} isn&apos;t available yet. Everything else on this page works now.</p>
      </div>
    );
  }
  if (!user) {
    return (
      <div className="card relative overflow-hidden p-6 text-center" data-testid="sign-in-gate">
        <div aria-hidden className="bg-accent absolute inset-x-0 top-0 h-1" />
        <Sparkles className="mx-auto h-6 w-6 text-accent" />
        <p className="mt-2 text-lg font-semibold text-ink">Sign in to use {what}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-2">It&apos;s free. We ask you to sign in so AI features stay fair for everyone. Your files still aren&apos;t stored.</p>
        <div className="mt-4 flex justify-center gap-2">
          <ButtonLink href="/sign-in" size="sm">
            Sign in
          </ButtonLink>
          <ButtonLink href="/sign-up" size="sm" variant="secondary">
            Create account
          </ButtonLink>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
