"use client";
import { Bell, Blocks, ChartLine, ChevronLeft, CreditCard, Frame, Gauge, History, LayoutGrid, Lock, LogOut, Mail, Settings2, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { LogoMark } from "@/components/site/logo";
import { ThemeMenu } from "@/components/site/theme-menu";
import { api, ApiClientError } from "@/lib/client/api";
import { authErrorMessage, useAuth } from "@/lib/client/auth";
import { googleSignIn } from "@/lib/client/firebase";
import { cn } from "@/lib/utils/cn";
import { AdminsSection } from "./admins";
import { AnalyticsSection } from "./analytics";
import { AuditSection } from "./audit";
import { IntegrationsSection } from "./integrations";
import { NotificationsSection } from "./notifications";
import { Overview } from "./overview";
import { PaymentsSection } from "./payments";
import { SettingsEditor } from "./settings";
import type { AdminMe } from "./shared";
import { SubscribersSection } from "./subscribers";
import { UsersSection } from "./users";

const SECTIONS = [
  { id: "overview", label: "Overview", icon: Gauge },
  { id: "analytics", label: "Analytics", icon: ChartLine },
  { id: "users", label: "Users", icon: Users },
  { id: "admins", label: "Dashboard access", icon: ShieldCheck },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "newsletter", label: "Newsletter", icon: Mail },
  { id: "integrations", label: "Integrations & keys", icon: Blocks },
  { id: "tools", label: "Tools & AI", icon: LayoutGrid },
  { id: "boards", label: "Boards", icon: Frame },
  { id: "notifications", label: "Push notifications", icon: Bell },
  { id: "site", label: "Site & apps", icon: Settings2 },
  { id: "audit", label: "Activity log", icon: History },
] as const;
/** Pages that keep themselves up to date. Pages with forms don't, so typing is never overwritten. */
const LIVE = new Set<string>(["overview", "analytics", "users", "admins", "newsletter", "notifications", "audit"]);
type SectionId = (typeof SECTIONS)[number]["id"];
const isSection = (v: string): v is SectionId => SECTIONS.some((s) => s.id === v);

function Gate({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-5">
      <div className="card w-full max-w-md p-8 text-center" data-testid="admin-gate">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-[14px] bg-accent-tint text-accent">
          <Lock className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <h1 className="mt-4 text-xl font-medium text-ink">{title}</h1>
        <p className="mt-1 text-ink-2">{text}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>
      </div>
    </div>
  );
}

/** Signed in, but the address isn't proven yet: the dashboard only opens for confirmed emails. */
function ConfirmEmailGate() {
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>, done?: string) => {
    setBusy(true);
    try {
      await fn();
      if (done) toast.success(done);
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Gate title="Confirm your email first" text={`The dashboard only opens once ${auth.user?.email} is confirmed.${googleSignIn ? " Continuing with Google confirms it straight away." : ""}`}>
      {googleSignIn && (
        <Button className="w-full" disabled={busy} onClick={() => run(auth.signInWithGoogle)}>
          Continue with Google
        </Button>
      )}
      <Button variant="secondary" disabled={busy} onClick={() => run(auth.resendVerification, "Email sent. Check your spam folder too.")}>
        Email me a link
      </Button>
      <Button variant="secondary" disabled={busy} onClick={() => run(auth.reload)}>
        I&apos;ve confirmed it
      </Button>
      <Button variant="ghost" onClick={() => auth.signOut()}>
        Sign out
      </Button>
    </Gate>
  );
}

export function AdminApp() {
  const auth = useAuth();
  const [me, setMe] = useState<AdminMe | null>(null);
  const [denied, setDenied] = useState<null | { status: number; message: string }>(null);
  const [section, setSection] = useState<SectionId>("overview");

  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1);
      if (isSection(h)) setSection(h);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  useEffect(() => {
    if (!auth.user) return;
    api<AdminMe>("/api/admin/me", { token: auth.getToken })
      .then((m) => (setMe(m), setDenied(null)))
      .catch((e) => setDenied({ status: e instanceof ApiClientError ? e.status : 0, message: (e as Error).message }));
  }, [auth.user, auth.getToken]);

  const go = (id: string) => {
    if (!isSection(id)) return;
    setSection(id);
    history.replaceState(null, "", `#${id}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (auth.loading) return <div className="grid min-h-dvh place-items-center"><LensLoader size={56} /></div>;
  if (!auth.user)
    return (
      <Gate title="Admin dashboard" text="Sign in with an approved, verified email to continue.">
        <ButtonLink href="/sign-in?next=/manage">Sign in</ButtonLink>
      </Gate>
    );
  if (denied && !auth.user.emailVerified) return <ConfirmEmailGate />;
  if (denied)
    return (
      <Gate title={denied.status === 403 ? "No access" : "Couldn't open the dashboard"} text={denied.status === 403 ? `${auth.user.email} doesn't have dashboard access. Ask an owner to add you.` : denied.message}>
        <ButtonLink href="/" variant="secondary">Back to site</ButtonLink>
        <Button variant="ghost" onClick={() => auth.signOut()}>Sign out</Button>
      </Gate>
    );
  if (!me) return <div className="grid min-h-dvh place-items-center"><LensLoader size={56} label="Checking access" /></div>;

  // Payments is owner-only; the server refuses everyone else too.
  const owner = me.role === "owner";
  const sections = SECTIONS.filter((s) => owner || s.id !== "payments");
  const current = sections.find((s) => s.id === section) ?? sections[0];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="border-line lg:sticky lg:top-0 lg:h-dvh lg:border-e">
        <div className="relative flex h-full flex-col overflow-hidden bg-surface p-4">
          <div className="relative flex items-center gap-2.5 px-2 py-1">
            <LogoMark size={28} animated />
            <div>
              <p className="text-[15px] font-medium leading-5 text-ink">snapdeft</p>
              <p className="text-xs text-ink-3">Admin</p>
            </div>
          </div>
          <nav aria-label="Admin sections" className="no-scrollbar relative mt-5 flex gap-0.5 overflow-x-auto lg:flex-col lg:overflow-visible">
            {sections.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(s.id)}
                data-testid={`admin-nav-${s.id}`}
                aria-current={current.id === s.id ? "page" : undefined}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2.5 rounded-[12px] px-3 text-sm transition-colors",
                  current.id === s.id ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink",
                )}
              >
                <s.icon className={cn("h-4 w-4", current.id === s.id ? "text-accent" : "text-ink-3")} strokeWidth={1.75} /> {s.label}
              </button>
            ))}
          </nav>
          <div className="relative mt-auto hidden space-y-2 pt-6 lg:block">
            <Link href="/" className="flex items-center gap-2 rounded-[12px] px-3 py-2 text-sm text-ink-3 transition-colors hover:text-ink">
              <ChevronLeft className="h-4 w-4" /> Back to site
            </Link>
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="glass sticky top-0 z-30 flex items-center gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-3 text-lg font-medium text-ink">
              <span className="truncate">{current.label}</span>
              {LIVE.has(current.id) && (
                <span className="flex shrink-0 items-center gap-1.5 text-xs font-normal text-ink-2" title="Updates by itself while this page is open" data-testid="admin-live">
                  <span className="h-2 w-2 rounded-full bg-success" aria-hidden /> Live
                </span>
              )}
            </h1>
          </div>
          <span className="hidden text-sm text-ink-2 sm:inline" data-testid="admin-email">
            {me.email}
          </span>
          <Badge tone={me.role === "owner" ? "spark" : "neutral"}>{me.role}</Badge>
          <ThemeMenu />
          <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => auth.signOut()}>
            <LogOut className="h-5 w-5" />
          </Button>
        </header>
        <main className="mx-auto max-w-6xl animate-rise p-5" key={current.id}>
          {current.id === "overview" && <Overview me={me} go={go} />}
          {section === "analytics" && <AnalyticsSection />}
          {current.id === "payments" && <PaymentsSection />}
          {section === "newsletter" && <SubscribersSection />}
          {section === "users" && <UsersSection myEmail={me.email} />}
          {section === "admins" && <AdminsSection role={me.role} />}
          {section === "integrations" && <IntegrationsSection />}
          {section === "tools" && <SettingsEditor view="tools" owner={owner} />}
          {section === "boards" && <SettingsEditor view="boards" owner={owner} />}
          {section === "notifications" && <NotificationsSection />}
          {section === "site" && <SettingsEditor view="site" owner={owner} />}
          {section === "audit" && <AuditSection />}
        </main>
      </div>
    </div>
  );
}
