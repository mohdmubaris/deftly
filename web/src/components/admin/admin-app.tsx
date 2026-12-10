"use client";
import { Bell, Blocks, ChevronLeft, Gauge, History, LayoutGrid, Lock, LogOut, Settings2, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { LogoMark } from "@/components/site/logo";
import { ThemeMenu } from "@/components/site/theme-menu";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { cn } from "@/lib/utils/cn";
import { AdminsSection } from "./admins";
import { AuditSection } from "./audit";
import { IntegrationsSection } from "./integrations";
import { NotificationsSection } from "./notifications";
import { Overview } from "./overview";
import { SettingsEditor } from "./settings";
import type { AdminMe } from "./shared";
import { UsersSection } from "./users";

const SECTIONS = [
  { id: "overview", label: "Overview", icon: Gauge },
  { id: "users", label: "Users", icon: Users },
  { id: "admins", label: "Dashboard access", icon: ShieldCheck },
  { id: "integrations", label: "Integrations & keys", icon: Blocks },
  { id: "tools", label: "Tools & AI", icon: LayoutGrid },
  { id: "notifications", label: "Push notifications", icon: Bell },
  { id: "site", label: "Site & apps", icon: Settings2 },
  { id: "audit", label: "Activity log", icon: History },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];
const isSection = (v: string): v is SectionId => SECTIONS.some((s) => s.id === v);

function Gate({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center px-5">
      <div className="card w-full max-w-md p-8 text-center" data-testid="admin-gate">
        <span className="bg-grad mx-auto grid h-14 w-14 place-items-center rounded-2xl text-accent-ink">
          <Lock className="h-7 w-7" />
        </span>
        <h1 className="mt-4 text-xl font-bold text-ink">{title}</h1>
        <p className="mt-1 text-ink-2">{text}</p>
        <div className="mt-5 flex justify-center gap-2">{children}</div>
      </div>
    </div>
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
  if (denied)
    return (
      <Gate title={denied.status === 403 ? "No access" : "Couldn't open the dashboard"} text={denied.status === 403 ? `${auth.user.email} doesn't have dashboard access. Ask an owner to add you.` : denied.message}>
        <ButtonLink href="/" variant="secondary">Back to site</ButtonLink>
        <Button variant="ghost" onClick={() => auth.signOut()}>Sign out</Button>
      </Gate>
    );
  if (!me) return <div className="grid min-h-dvh place-items-center"><LensLoader size={56} label="Checking access" /></div>;

  const current = SECTIONS.find((s) => s.id === section)!;
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <aside className="border-line lg:sticky lg:top-0 lg:h-dvh lg:border-e">
        <div className="relative flex h-full flex-col overflow-hidden bg-[#0b0b0c] p-4 text-white">
          <div aria-hidden className="bg-grad-animated absolute -start-20 -top-24 h-64 w-64 rounded-full opacity-40 blur-[80px]" />
          <div className="relative flex items-center gap-2.5 px-2 py-1">
            <LogoMark size={34} />
            <div>
              <p className="font-extrabold tracking-tight">deftly</p>
              <p className="text-xs text-white/50">Admin</p>
            </div>
          </div>
          <nav aria-label="Admin sections" className="no-scrollbar relative mt-5 flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(s.id)}
                data-testid={`admin-nav-${s.id}`}
                aria-current={section === s.id ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition",
                  section === s.id ? "bg-white/12 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]" : "text-white/60 hover:bg-white/5 hover:text-white",
                )}
              >
                <s.icon className={cn("h-[18px] w-[18px]", section === s.id && "text-spark")} /> {s.label}
              </button>
            ))}
          </nav>
          <div className="relative mt-auto hidden space-y-2 pt-6 lg:block">
            <Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white/60 hover:text-white">
              <ChevronLeft className="h-4 w-4" /> Back to site
            </Link>
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="glass sticky top-0 z-30 flex items-center gap-3 border-b border-line px-5 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold tracking-tight text-ink">{current.label}</h1>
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
        <main className="mx-auto max-w-6xl animate-rise p-5" key={section}>
          {section === "overview" && <Overview me={me} go={go} />}
          {section === "users" && <UsersSection myEmail={me.email} />}
          {section === "admins" && <AdminsSection role={me.role} />}
          {section === "integrations" && <IntegrationsSection />}
          {section === "tools" && <SettingsEditor view="tools" />}
          {section === "notifications" && <NotificationsSection />}
          {section === "site" && <SettingsEditor view="site" />}
          {section === "audit" && <AuditSection />}
        </main>
      </div>
    </div>
  );
}
