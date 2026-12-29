"use client";
import { appleSignIn, googleSignIn } from "@/lib/client/firebase";
import { ArrowRight, Fingerprint, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { LogoMark } from "@/components/site/logo";
import { site } from "@/lib/site";
import { track } from "@/lib/client/analytics";
import { authErrorMessage, useAuth } from "@/lib/client/auth";
import { haptic } from "@/lib/client/haptics";
import { passkeysSupported } from "@/lib/client/passkeys";

type Mode = "sign-in" | "sign-up" | "forgot";

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
    </svg>
  );
}
function AppleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M16.37 1.43c0 1.14-.42 2.2-1.12 2.98-.84.93-2.2 1.65-3.3 1.56-.14-1.1.41-2.27 1.1-3.03.78-.86 2.1-1.5 3.32-1.51ZM20.5 17.1c-.58 1.33-.86 1.92-1.6 3.1-1.04 1.64-2.5 3.68-4.3 3.7-1.6.01-2.02-1.05-4.2-1.03-2.18.01-2.63 1.05-4.24 1.03-1.8-.02-3.18-1.86-4.22-3.5C-.98 15.84-.68 10.5 1.96 8.04c.94-.88 2.42-1.48 3.83-1.5 1.6-.03 2.6 1.06 3.93 1.06 1.28 0 2.07-1.06 3.92-1.06 1.4 0 2.88.76 3.94 2.08-3.46 1.9-2.9 6.84.92 8.48Z" />
    </svg>
  );
}

const TITLES: Record<Mode, { title: string; sub: string }> = {
  "sign-in": { title: "Welcome back", sub: "Sign in to use AI features and keep your settings in sync." },
  "sign-up": { title: "Create your account", sub: "Free forever. Your files still stay on your device." },
  forgot: { title: "Reset your password", sub: "We'll email you a link to choose a new one." },
};

function nextUrl() {
  if (typeof window === "undefined") return "/account";
  const n = new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/account";
}

export function AuthForm({ mode }: { mode: Mode }) {
  const auth = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<null | "google" | "apple" | "email" | "passkey">(null);
  const [pkOk, setPkOk] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection after hydration
  useEffect(() => setPkOk(passkeysSupported()), []);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const run = async (kind: "google" | "apple" | "email" | "passkey", fn: () => Promise<void>, after: () => void) => {
    setError(null);
    setBusy(kind);
    try {
      await fn();
      haptic("success");
      after();
    } catch (e) {
      haptic("error");
      setError(authErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const done = () => router.push(nextUrl());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || (mode !== "forgot" && !password)) return setError("Enter your email and password.");
    if (auth.devMode) {
      if (mode === "forgot") return setError(`We can't send reset emails right now. Please write to ${site.supportEmail} and we'll help you.`);
      if (mode === "sign-up" && password.length < 8) return setError("Use at least 8 characters for your password.");
      return run("email", () => auth.devAuth(mode, email, password, name), done);
    }
    if (mode === "forgot") return run("email", () => auth.resetPassword(email), () => setSent(true));
    if (mode === "sign-up") {
      if (password.length < 8) return setError("Use at least 8 characters for your password.");
      return run("email", () => auth.signUpWithEmail(name, email, password), () => {
        track("signup", { method: "email" });
        toast.success("Account created", { description: "Check your inbox to verify your email." });
        done();
      });
    }
    return run("email", () => auth.signInWithEmail(email, password), done);
  };

  const t = TITLES[mode];
  const social = auth.configured && (googleSignIn || appleSignIn);
  return (
    <div className="mx-auto w-full max-w-md animate-rise">
      <div>
        <div className="rounded-[28px] border border-line bg-surface p-6 sm:p-8">
          <LogoMark size={44} animated />
          <h1 className="mt-5 text-2xl font-medium tracking-[-0.02em] text-ink">{t.title}</h1>
          <p className="mt-1 text-ink-2">{t.sub}</p>

          {!auth.configured && !auth.devMode && (
            <p className="mt-6 rounded-[18px] bg-warning/12 p-4 text-sm text-warning" data-testid="auth-not-configured">
              Sign-in isn&apos;t available right now. You can use every free tool without an account.
            </p>
          )}

          {mode === "sign-in" && (auth.configured || auth.devMode) && pkOk && (
            <div className="mt-6">
              <Button variant="secondary" size="lg" className="w-full" disabled={!!busy} onClick={() => {
                  let ok = false;
                  void run("passkey", async () => { ok = await auth.signInWithPasskey(); }, () => ok && done());
                }} data-testid="auth-passkey">
                {busy === "passkey" ? <LensLoader size={22} /> : <Fingerprint className="h-[18px] w-[18px]" strokeWidth={1.75} />} Sign in with a passkey
              </Button>
              {!social && (
                <div className="mt-4 flex items-center gap-3 text-xs text-ink-3">
                  <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
                </div>
              )}
            </div>
          )}
          {social && mode !== "forgot" && (
            <div className={mode === "sign-in" && pkOk ? "mt-2.5 grid gap-2.5" : "mt-6 grid gap-2.5"}>
              {appleSignIn && (
              <Button variant="dark" size="lg" disabled={!!busy} onClick={() => run("apple", auth.signInWithApple, done)} data-testid="auth-apple">
                {busy === "apple" ? <LensLoader size={22} /> : <AppleGlyph />} Continue with Apple
              </Button>
              )}
              {googleSignIn && (
              <Button variant="secondary" size="lg" disabled={!!busy} onClick={() => run("google", auth.signInWithGoogle, done)} data-testid="auth-google">
                {busy === "google" ? <LensLoader size={22} /> : <GoogleGlyph />} Continue with Google
              </Button>
              )}
              <div className="my-2 flex items-center gap-3 text-xs text-ink-3">
                <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
              </div>
            </div>
          )}

          {sent ? (
            <div className="mt-6 rounded-[18px] bg-success/12 p-4 text-sm text-success" role="status">
              <Mail className="mb-1 h-5 w-5" /> If an account exists for {email}, a reset link is on its way. Check your inbox and spam folder.
            </div>
          ) : (
            (auth.configured || auth.devMode) && (
              <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
                {mode === "sign-up" && (
                  <Field label="Your name" htmlFor="name">
                    <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sara Ahmed" />
                  </Field>
                )}
                <Field label="Email" htmlFor="email">
                  <Input id="email" type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" data-testid="auth-email" />
                </Field>
                {mode !== "forgot" && (
                  <Field
                    label="Password"
                    htmlFor="password"
                    hint={
                      mode === "sign-in" ? (
                        <Link href="/forgot-password" className="text-accent hover:underline">
                          Forgot password?
                        </Link>
                      ) : (
                        "At least 8 characters"
                      )
                    }
                  >
                    <Input id="password" type="password" required minLength={8} autoComplete={mode === "sign-up" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} data-testid="auth-password" />
                  </Field>
                )}
                {error && (
                  <p className="rounded-[14px] bg-danger/10 px-3 py-2 text-sm text-danger" role="alert" data-testid="auth-error">
                    {error}
                  </p>
                )}
                <Button type="submit" size="lg" className="w-full" disabled={!!busy || !email || (mode !== "forgot" && !password)} data-testid="auth-submit">
                  {busy === "email" ? <LensLoader size={22} /> : null}
                  {mode === "sign-in" ? "Sign in" : mode === "sign-up" ? "Create account" : "Send reset link"}
                  {!busy && <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />}
                </Button>
              </form>
            )
          )}

          <p className="mt-6 text-center text-sm text-ink-2">
            {mode === "sign-in" ? (
              <>
                New to Snapdeft?{" "}
                <Link href="/sign-up" className="font-semibold text-accent hover:underline">
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <Link href="/sign-in" className="font-semibold text-accent hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
      {mode === "sign-up" && (
        <p className="mt-4 text-center text-xs leading-relaxed text-ink-3">
          By creating an account you agree to the{" "}
          <Link href="/terms" className="underline">
            Terms
          </Link>
          ,{" "}
          <Link href="/acceptable-use" className="underline">
            Acceptable Use Policy
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
      )}
    </div>
  );
}
