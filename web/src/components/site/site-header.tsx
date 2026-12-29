"use client";
import { ChevronLeft, CreditCard, FolderOpen, Frame, LifeBuoy, LogOut, Palette, Search, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/client/auth";
import { useBoardOptions } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";
import { Logo } from "./logo";
import { ThemeMenu } from "./theme-menu";
import { ToolsMegaMenu } from "./tools-mega-menu";
import { TOOLS } from "@/lib/tools";
import { NotificationBell } from "./notification-bell";
import { useDismiss } from "./use-dismiss";

const NAV = [
  { href: "/boards", label: "Boards" },
  { href: "/pricing", label: "Pricing" },
  { href: "/library", label: "My files" },
  { href: "/download", label: "Get the app" },
  { href: "/blog", label: "Blog" },
];

export function openCommandPalette() {
  window.dispatchEvent(new Event("snapdeft:command"));
}

function Avatar({ name, photo }: { name: string; photo: string | null }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element -- provider avatar URLs are arbitrary hosts
    return <img src={photo} alt="" className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" />;
  }
  return <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-[13px] font-medium text-ink">{name.slice(0, 1).toUpperCase()}</span>;
}

const ACCOUNT_LINKS = [
  { href: "/account", label: "Profile and settings", icon: UserRound },
  { href: "/account#subscription", label: "Plan and AI credits", icon: CreditCard },
  { href: "/boards", label: "My boards", icon: Frame },
  { href: "/library", label: "My files", icon: FolderOpen },
  { href: "/account#security", label: "Password and passkeys", icon: ShieldCheck },
  { href: "/account#appearance", label: "Appearance", icon: Palette },
  { href: "/account#help", label: "Help and contact", icon: LifeBuoy },
];

function AccountButton() {
  const { user, loading, signOut } = useAuth();
  const boards = useBoardOptions().enabled;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, ref, close);
  if (loading) return <span className="skeleton h-8 w-16" />;
  if (!user) {
    return (
      <Link href="/sign-in" data-testid="header-sign-in" className="rounded-[12px] px-3 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink">
        Sign in
      </Link>
    );
  }
  const name = user.displayName || user.email || "You";
  return (
    <>
      {/* Phones go straight to the Profile screen; larger screens get a menu. */}
      <Link href="/account" aria-label="Your profile" className="grid h-10 w-10 place-items-center rounded-full md:hidden">
        <Avatar name={name} photo={user.photoURL} />
      </Link>
      <div ref={ref} className="relative hidden md:block">
        <button type="button" onClick={() => setOpen((v) => !v)} className="block rounded-full transition-opacity hover:opacity-80" aria-label="Account menu" aria-expanded={open} data-testid="account-menu">
          <Avatar name={name} photo={user.photoURL} />
        </button>
        {open && (
          <div className="glass absolute end-0 top-12 z-50 w-72 animate-rise rounded-[24px] p-2">
            <div className="flex items-center gap-3 px-2 pb-3 pt-2">
              <Avatar name={name} photo={user.photoURL} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{user.displayName || "Your account"}</p>
                <p className="truncate text-xs text-ink-2">{user.email}</p>
              </div>
            </div>
            <div className="border-t border-line py-1">
              {ACCOUNT_LINKS.filter((l) => boards || l.href !== "/boards").map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} onClick={close} className="flex h-10 items-center gap-3 rounded-[14px] px-2.5 text-sm text-ink transition-colors hover:bg-surface-2">
                  <Icon className="h-4 w-4 text-ink-2" strokeWidth={1.6} /> {label}
                </Link>
              ))}
            </div>
            <div className="border-t border-line pt-1">
              <button type="button" onClick={() => (close(), void signOut())} className="flex h-10 w-full items-center gap-3 rounded-[14px] px-2.5 text-sm text-danger transition-colors hover:bg-surface-2">
                <LogOut className="h-4 w-4" strokeWidth={1.6} /> Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function SiteHeader() {
  const boards = useBoardOptions().enabled;
  const { user } = useAuth();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // Phones: inside a tool the bar shows a back button and the tool's name, like an app screen.
  const tool = TOOLS.find((x) => pathname === `/tools/${x.slug}`);

  return (
    <header className="wrap pointer-events-none sticky top-0 z-40 h-0 !px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:!px-5 lg:!px-[5vw] [&>*]:pointer-events-auto">
      <div
        className={cn(
          "relative flex glass-bar h-14 items-center gap-2 rounded-[20px] pe-2.5",
          tool ? "ps-1.5 md:ps-4" : "ps-4",
          scrolled && "is-raised",
        )}
      >
        {tool && (
          <Link href="/tools" aria-label="Back to all tools" className="flex h-11 min-w-0 items-center gap-1 rounded-[14px] pe-2 text-[15px] font-medium text-ink md:hidden">
            <ChevronLeft className="h-5 w-5 shrink-0 rtl:-scale-x-100" strokeWidth={1.75} />
            <span className="truncate">{tool.name}</span>
          </Link>
        )}
        <Link href="/" aria-label="Snapdeft home" className={cn("me-4 rounded-[12px]", tool && "hidden md:block")}>
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
          <ToolsMegaMenu />
          {NAV.filter((n) => boards || n.href !== "/boards").map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn("rounded-[12px] px-3 py-1.5 text-sm transition-colors", pathname.startsWith(n.href) ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink")}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden h-8 w-48 items-center gap-2 rounded-[12px] border border-line bg-surface-2/60 px-2.5 text-sm text-ink-3 transition-colors hover:border-line-strong sm:flex"
            aria-label="Search tools"
          >
            <Search className="h-4 w-4" strokeWidth={1.5} />
            <span>Search</span>
            <kbd className="ms-auto rounded-[6px] border border-line bg-surface px-1 font-mono text-[11px] text-ink-3">⌘K</kbd>
          </button>
          <button type="button" onClick={openCommandPalette} aria-label="Search" className="grid h-10 w-10 place-items-center rounded-[14px] text-ink-2 sm:hidden">
            <Search className="h-[18px] w-[18px]" strokeWidth={1.6} />
          </button>
          <NotificationBell />
          {/* Phones: once signed in the bell takes this place, and light and dark are under Profile. */}
          <div className={user ? "max-sm:hidden" : undefined}>
            <ThemeMenu />
          </div>
          <AccountButton />
        </div>
      </div>
    </header>
  );
}
