"use client";
import { BadgeCheck, Bell, ChevronRight, CreditCard, Fingerprint, FolderOpen, HardDrive, KeyRound, LifeBuoy, LogOut, MailCheck, NotebookPen, Palette, Pencil, ShieldCheck, Smartphone, Trash, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { AppearancePicker } from "@/components/site/theme-menu";
import { openQuickNote } from "@/components/tools/notes/notes-global";
import { notifyState, requestNotify, type NotifyState } from "@/components/tools/notes/notify";
import { PasskeysSection } from "./passkeys-section";
import { SubscriptionSection } from "./subscription-section";
import { api } from "@/lib/client/api";
import { authErrorMessage, useAuth } from "@/lib/client/auth";
import { haptic } from "@/lib/client/haptics";
import { clearAllLocalData, keepInBrowser, setKeepInBrowser, storageEstimate } from "@/lib/client/local-store";
import { LEGAL_PAGES } from "@/lib/legal";
import { formatBytes } from "@/lib/utils/format";

interface Me {
  isAdmin: boolean;
  usage: { aiRequestsToday: number; aiRequestsPerDay: number | null };
}

function Section({ icon: Icon, title, children, id }: { icon: LucideIcon; title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="card scroll-mt-28 p-5 sm:p-6">
      <h2 className="mb-4 flex items-center gap-2.5 text-lg font-medium text-ink">
        <Icon className="h-5 w-5 text-accent" strokeWidth={1.75} /> {title}
      </h2>
      {children}
    </section>
  );
}

/** One line in a settings list: icon, label, optional detail, arrow. */
function Row({ icon: Icon, label, detail, href, onClick }: { icon?: LucideIcon; label: string; detail?: string; href?: string; onClick?: () => void }) {
  const className = "flex min-h-12 w-full items-center gap-3 py-2 text-start text-[15px] text-ink transition-colors hover:text-accent";
  const body = (
    <>
      {Icon && <Icon className="h-[18px] w-[18px] shrink-0 text-ink-2" strokeWidth={1.6} />}
      <span className="min-w-0 flex-1">
        {label}
        {detail && <span className="block text-sm text-ink-2">{detail}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-3 rtl:-scale-x-100" strokeWidth={1.75} />
    </>
  );
  return <li>{href ? <Link href={href} className={className}>{body}</Link> : <button type="button" onClick={onClick} className={className}>{body}</button>}</li>;
}

const SHORTCUTS: { href: string; label: string; icon: LucideIcon; member?: boolean }[] = [
  { href: "#subscription", label: "Plan and credits", icon: CreditCard, member: true },
  { href: "/library", label: "My files", icon: FolderOpen },
  { href: "#appearance", label: "Appearance", icon: Palette },
  { href: "#preferences", label: "Preferences", icon: Bell },
  { href: "#storage", label: "Storage", icon: HardDrive },
  { href: "#security", label: "Security", icon: ShieldCheck, member: true },
  { href: "#help", label: "Help", icon: LifeBuoy },
];

const NOTIFY_TEXT: Record<NotifyState, string> = {
  granted: "On. To-do reminders appear while Snapdeft is open.",
  default: "Get your to-do reminders while Snapdeft is open.",
  denied: "Blocked in your browser. Allow notifications for this site in the browser's settings.",
  unsupported: "This browser can't show notifications. On iPhone, add Snapdeft to your Home Screen first.",
};

const PROVIDER_LABEL: Record<string, string> = { "google.com": "Google", "apple.com": "Apple", password: "Email & password", dev: "Email & password" };

export function AccountView() {
  const auth = useAuth();
  const { user, loading } = auth;
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [haptics, setHaptics] = useState(true);
  const [keep, setKeep] = useState(true);
  const [notify, setNotify] = useState<NotifyState>("unsupported");
  const [checking, setChecking] = useState(false);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwBusy, setPwBusy] = useState(false);

  const refreshStorage = useCallback(() => void storageEstimate().then(setUsage), []);
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- read browser-only preferences after mount */
    setHaptics(localStorage.getItem("snapdeft.haptics") !== "off");
    setKeep(keepInBrowser());
    setNotify(notifyState());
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

  // Links such as /account#security arrive before the signed-in sections exist: scroll once they do.
  useEffect(() => {
    if (loading || !window.location.hash) return;
    const t = window.setTimeout(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView(), 50);
    return () => window.clearTimeout(t);
  }, [loading]);

  const resend = () =>
    auth
      .resendVerification()
      .then(() => toast.success("Email sent", { description: "Open the link in it, then come back here. Check spam if you can't see it." }))
      .catch((e) => toast.error(authErrorMessage(e)));
  const checkVerified = async () => {
    setChecking(true);
    try {
      await auth.reload();
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setChecking(false);
    }
  };

  const signOut = async () => {
    await auth.signOut();
    haptic("tick");
    toast.success("Signed out");
    router.push("/");
  };

  return (
    <div className="wrap grid grid-cols-1 gap-4 py-5 sm:py-10 lg:grid-cols-[220px_minmax(0,56rem)] lg:gap-x-10">
      <div className="animate-rise lg:col-span-2 lg:mb-4">
        <h1 className="text-[28px] font-medium tracking-[-0.02em] text-ink sm:text-4xl">Profile</h1>
        <p className="mt-1 text-ink-2 max-sm:hidden">Your account, plan, appearance and the files kept in this browser.</p>
      </div>

      {/* Phones: tiles. Larger screens: a list that stays in view. */}
      <nav aria-label="Profile sections" className="max-lg:order-1 lg:row-span-2">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:sticky lg:top-28 lg:grid-cols-1 lg:gap-0.5" data-testid="account-shortcuts">
          {SHORTCUTS.filter((s) => user || !s.member).map(({ href, label, icon: Icon }) => (
            <li key={href} className="max-sm:last:odd:col-span-2">
              <Link href={href} className="flex h-14 items-center gap-3 rounded-[18px] border border-line bg-surface px-3.5 text-sm font-medium text-ink transition-[background-color,transform] duration-150 active:scale-[0.98] lg:h-10 lg:rounded-[14px] lg:border-0 lg:bg-transparent lg:font-normal lg:hover:bg-surface-2">
                <Icon className="h-[18px] w-[18px] shrink-0 text-accent" strokeWidth={1.6} /> <span className="truncate">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="contents lg:grid lg:grid-cols-1 lg:gap-4 [&>*]:min-w-0 max-lg:[&>*]:order-2 max-lg:[&>*:first-child]:order-none">

      {loading ? (
        <div className="card space-y-3 p-6">
          <div className="skeleton h-6 w-40" />
          <div className="skeleton h-4 w-64" />
        </div>
      ) : user ? (
        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-4">
            {user.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element -- provider avatar URLs are arbitrary hosts
              <img src={user.photoURL} alt="" className="h-14 w-14 rounded-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <span className="grid h-14 w-14 place-items-center rounded-full bg-surface-2 text-xl font-medium text-ink">{(user.displayName || user.email || "?").slice(0, 1).toUpperCase()}</span>
            )}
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
                {user.emailVerified && (
                  <Badge tone="success">
                    <BadgeCheck className="h-3 w-3" /> Verified
                  </Badge>
                )}
              </p>
              <p className="mt-1 text-xs text-ink-3">Signed in with {user.providers.map((p) => PROVIDER_LABEL[p] ?? p).join(", ")}</p>
            </div>
          </div>
          {!user.emailVerified && (
            <div className="mt-5 rounded-[18px] bg-surface-2 p-4" data-testid="verify-email">
              <p className="flex items-center gap-2 font-medium text-ink">
                <MailCheck className="h-[18px] w-[18px] text-accent" strokeWidth={1.75} /> Confirm your email
              </p>
              <p className="mt-1 text-sm text-ink-2">Send yourself a link, open it, then tap &quot;I&apos;ve confirmed it&quot;. Passkeys need this.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" onClick={resend}>
                  Send the link
                </Button>
                <Button size="sm" variant="secondary" disabled={checking} onClick={checkVerified}>
                  I&apos;ve confirmed it
                </Button>
              </div>
            </div>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={signOut} data-testid="sign-out">
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </section>
      ) : (
        <section className="card relative overflow-hidden p-6">
          <p className="text-lg font-semibold text-ink">You&apos;re not signed in</p>
          <p className="mt-1 text-ink-2">You don&apos;t need an account for on-device tools. Sign in to use AI features like Chat with PDF and transcription.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ButtonLink href="/sign-in?next=/account" size="sm">
              Sign in
            </ButtonLink>
            <ButtonLink href="/sign-up" size="sm" variant="secondary">
              Create account
            </ButtonLink>
          </div>
        </section>
      )}

      {user && (
        <Section icon={CreditCard} title="Plan and AI credits" id="subscription">
          <SubscriptionSection credits={me ? { used: me.usage.aiRequestsToday, limit: me.usage.aiRequestsPerDay } : null} />
        </Section>
      )}

      <Section icon={Palette} title="Appearance" id="appearance">
        <AppearancePicker />
      </Section>

      <Section icon={Bell} title="Preferences" id="preferences">
        <Switch
          checked={haptics}
          onChange={(v) => {
            setHaptics(v);
            localStorage.setItem("snapdeft.haptics", v ? "on" : "off");
            if (v) haptic("success");
          }}
          label="Vibration (haptics)"
          description="A gentle buzz when something is done, on phones that support it."
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium text-ink">Notifications</p>
            <p className="mt-0.5 text-sm text-ink-2">{NOTIFY_TEXT[notify]}</p>
          </div>
          {notify === "default" && (
            <Button size="sm" variant="secondary" onClick={() => void requestNotify().then(setNotify)}>
              Turn on
            </Button>
          )}
        </div>
      </Section>

      <Section icon={HardDrive} title="Files in this browser" id="storage">
        <Switch
          checked={keep}
          onChange={(v) => {
            setKeep(v);
            setKeepInBrowser(v);
          }}
          label="Keep results in this browser"
          description="Results are stored only in this browser so you can find them in My files. They're never uploaded. Clearing your browser data deletes them."
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-sm text-ink-2">{usage ? `Using ${formatBytes(usage.usage)} of this browser's storage` : "Storage use unavailable"}</p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/library" variant="secondary" size="sm">
              Open My files
            </ButtonLink>
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              data-testid="clear-local"
              onClick={async () => {
                if (!window.confirm("Delete every file, board, code and recording kept in this browser? This can't be undone.")) return;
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
      <div id="security" className="grid scroll-mt-28 grid-cols-1 gap-4">
      {(user.providers.includes("password") || user.providers.includes("dev")) && (
        <Section icon={KeyRound} title="Password">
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

        <Section icon={Fingerprint} title="Passkeys" id="passkeys">
          <PasskeysSection />
        </Section>
      </div>
      )}

      <Section icon={LifeBuoy} title="Help and more" id="help">
        <ul className="divide-y divide-line">
          <Row icon={LifeBuoy} label="Contact us" href="/about" />
          <Row icon={NotebookPen} label="Write a quick note" onClick={openQuickNote} />
          <Row icon={Smartphone} label="Get the phone app" href="/download" />
          <Row icon={CreditCard} label="Compare plans" href="/pricing" />
          {LEGAL_PAGES.filter((p) => p.href !== "/about").map((p) => (
            <Row key={p.href} label={p.label} href={p.href} />
          ))}
        </ul>
      </Section>

      {user && (
        <section className="card border-danger/30 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-medium text-danger">
            <Trash className="h-5 w-5" /> Delete account
          </h2>
          <p className="mt-1 text-ink-2">Permanently delete your Snapdeft account and everything we keep about it. Files on your devices are not affected.</p>
          <ButtonLink href="/account/delete" variant="danger" size="sm" className="mt-4" data-testid="delete-account-link">
            Delete my account…
          </ButtonLink>
        </section>
      )}
      </div>
    </div>
  );
}
