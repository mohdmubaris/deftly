"use client";
import { BadgeCheck, Fingerprint, HardDrive, KeyRound, LogOut, Palette, Pencil, Sparkles, Trash, UserRound, Vibrate } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { AppearancePicker } from "@/components/site/theme-menu";
import { PasskeysSection } from "./passkeys-section";
import { api } from "@/lib/client/api";
import { authErrorMessage, useAuth } from "@/lib/client/auth";
import { haptic } from "@/lib/client/haptics";
import { clearAllLocalData, keepInBrowser, setKeepInBrowser, storageEstimate } from "@/lib/client/local-store";
import { formatBytes } from "@/lib/utils/format";

interface Me {
  isAdmin: boolean;
  usage: { aiRequestsToday: number; aiRequestsPerDay: number | null };
}

function Section({ icon, title, children, id }: { icon: ReactNode; title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="card p-5 sm:p-6">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-medium text-ink">
        <span className="text-accent">{icon}</span> {title}
      </h2>
      {children}
    </section>
  );
}

const PROVIDER_LABEL: Record<string, string> = { "google.com": "Google", "apple.com": "Apple", password: "Email & password", dev: "Email & password (local test account)" };

export function AccountView() {
  const auth = useAuth();
  const { user, loading } = auth;
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [haptics, setHaptics] = useState(true);
  const [keep, setKeep] = useState(true);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwBusy, setPwBusy] = useState(false);

  const refreshStorage = useCallback(() => void storageEstimate().then(setUsage), []);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- read browser-only preferences after mount */
    setHaptics(localStorage.getItem("deftly.haptics") !== "off");
    setKeep(keepInBrowser());
    /* eslint-enable react-hooks/set-state-in-effect */
    refreshStorage();
  }, [refreshStorage]);
  useEffect(() => {
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill the editable name
    setName(user.displayName ?? "");
    api<Me>("/api/v1/me", { token: auth.getToken })
      .then(setMe)
      .catch(() => setMe(null));
  }, [user, auth.getToken]);

  const signOut = async () => {
    await auth.signOut();
    haptic("tick");
    toast.success("Signed out");
    router.push("/");
  };

  return (
    <div className="mx-auto grid max-w-3xl gap-4 px-5 py-10">
      <div className="animate-rise">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Account & settings</h1>
        <p className="mt-1 text-ink-2">Manage your profile, appearance and the data kept in this browser.</p>
      </div>

      {loading ? (
        <div className="card space-y-3 p-6">
          <div className="skeleton h-6 w-40" />
          <div className="skeleton h-4 w-64" />
        </div>
      ) : user ? (
        <Section icon={<UserRound className="h-5 w-5" />} title="Profile">
          <div className="flex flex-wrap items-center gap-4">
            <span className="bg-grad grid h-16 w-16 place-items-center rounded-full text-2xl font-bold text-accent-ink">{(user.displayName || user.email || "?").slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              {editing ? (
                <form
                  className="flex gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await auth.updateName(name);
                      setEditing(false);
                      toast.success("Name updated");
                    } catch (err) {
                      toast.error(authErrorMessage(err));
                    }
                  }}
                >
                  <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" autoFocus />
                  <Button type="submit" size="sm">
                    Save
                  </Button>
                </form>
              ) : (
                <p className="flex items-center gap-2 text-lg font-semibold text-ink">
                  {user.displayName || "Add your name"}
                  <button type="button" onClick={() => setEditing(true)} className="rounded-full p-1 text-ink-3 hover:text-ink" aria-label="Edit name">
                    <Pencil className="h-4 w-4" />
                  </button>
                </p>
              )}
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2" data-testid="account-email">
                {user.email}
                {user.emailVerified ? (
                  <Badge tone="success">
                    <BadgeCheck className="h-3 w-3" /> Verified
                  </Badge>
                ) : (
                  <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => auth.resendVerification().then(() => toast.success("Verification email sent"))}>
                    Verify email
                  </button>
                )}
              </p>
              <p className="mt-1 text-xs text-ink-3">Signed in with {user.providers.map((p) => PROVIDER_LABEL[p] ?? p).join(", ")}</p>
            </div>
          </div>
          {me && (
            <div className="mt-5 rounded-2xl bg-surface-2 p-4">
              <p className="flex items-center justify-between text-sm font-medium text-ink">
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-accent" /> AI uses today
                </span>
                <span className="font-mono tabular-nums" data-testid="ai-usage">
                  {me.usage.aiRequestsToday} / {me.usage.aiRequestsPerDay ?? "∞"}
                </span>
              </p>
              {me.usage.aiRequestsPerDay && <Progress className="mt-2" value={Math.min(1, me.usage.aiRequestsToday / me.usage.aiRequestsPerDay)} label="AI uses today" />}
              <p className="mt-2 text-xs text-ink-3">Resets every day at midnight UTC.</p>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={signOut} data-testid="sign-out">
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </Section>
      ) : (
        <section className="card relative overflow-hidden p-6">
          <div aria-hidden className="bg-grad absolute inset-x-0 top-0 h-1" />
          <p className="text-lg font-semibold text-ink">You&apos;re not signed in</p>
          <p className="mt-1 text-ink-2">You don&apos;t need an account for on-device tools. Sign in to use AI features like Chat with PDF and transcription.</p>
          <div className="mt-4 flex gap-2">
            <ButtonLink href="/sign-in?next=/account" size="sm">
              Sign in
            </ButtonLink>
            <ButtonLink href="/sign-up" size="sm" variant="secondary">
              Create account
            </ButtonLink>
          </div>
        </section>
      )}

      <Section icon={<Palette className="h-5 w-5" />} title="Appearance" id="appearance">
        <AppearancePicker />
      </Section>

      <Section icon={<Vibrate className="h-5 w-5" />} title="Feel">
        <Switch
          checked={haptics}
          onChange={(v) => {
            setHaptics(v);
            localStorage.setItem("deftly.haptics", v ? "on" : "off");
            if (v) haptic("success");
          }}
          label="Vibration (haptics)"
          description="A gentle buzz when something is done, on phones that support it."
        />
      </Section>

      <Section icon={<HardDrive className="h-5 w-5" />} title="Files in this browser">
        <Switch
          checked={keep}
          onChange={(v) => {
            setKeep(v);
            setKeepInBrowser(v);
          }}
          label="Keep results in this browser"
          description="Results are stored only in this browser (IndexedDB) so you can find them in My files. They're never uploaded. Clearing your browser data deletes them."
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-sm text-ink-2">{usage ? `Using ${formatBytes(usage.usage)} of this browser's storage` : "Storage use unavailable"}</p>
          <div className="flex gap-2">
            <ButtonLink href="/library" variant="secondary" size="sm">
              Open My files
            </ButtonLink>
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              data-testid="clear-local"
              onClick={async () => {
                if (!window.confirm("Delete every file, code and recording kept in this browser? This can't be undone.")) return;
                await clearAllLocalData();
                refreshStorage();
                toast.success("Everything kept in this browser was deleted");
              }}
            >
              <Trash className="h-4 w-4" /> Delete all browser data
            </Button>
          </div>
        </div>
      </Section>

      {user && (
        <Section icon={<Fingerprint className="h-5 w-5" />} title="Passkeys" id="passkeys">
          <PasskeysSection />
        </Section>
      )}

      {(user?.providers.includes("password") || user?.providers.includes("dev")) && (
        <Section icon={<KeyRound className="h-5 w-5" />} title="Password">
          <form
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              if (pw.next.length < 8) return toast.error("Use at least 8 characters for your new password.");
              setPwBusy(true);
              try {
                await auth.changePassword(pw.current, pw.next);
                setPw({ current: "", next: "" });
                toast.success("Password changed");
              } catch (err) {
                toast.error(authErrorMessage(err));
              } finally {
                setPwBusy(false);
              }
            }}
          >
            <Field label="Current password" htmlFor="pw-current">
              <Input id="pw-current" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            </Field>
            <Field label="New password" htmlFor="pw-next">
              <Input id="pw-next" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            </Field>
            <Button type="submit" disabled={pwBusy || !pw.current || !pw.next}>
              Change
            </Button>
          </form>
          <p className="mt-3 text-sm text-ink-3">
            Forgot it?{" "}
            <Link href="/forgot-password" className="text-accent hover:underline">
              Send a reset link
            </Link>
          </p>
        </Section>
      )}

      {user && (
        <section className="card border-danger/30 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-bold text-danger">
            <Trash className="h-5 w-5" /> Delete account
          </h2>
          <p className="mt-1 text-ink-2">Permanently delete your Deftly account and everything we keep about it. Files on your devices are not affected.</p>
          <ButtonLink href="/account/delete" variant="danger" size="sm" className="mt-4" data-testid="delete-account-link">
            Delete my account…
          </ButtonLink>
        </section>
      )}
    </div>
  );
}
