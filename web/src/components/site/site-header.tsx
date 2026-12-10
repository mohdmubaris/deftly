"use client";
import { LogOut, Menu, Search, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { useAuth } from "@/lib/client/auth";
import { cn } from "@/lib/utils/cn";
import { Logo } from "./logo";
import { ThemeMenu } from "./theme-menu";
import { TOOL_COLORS, TOOL_ICONS } from "./tool-icon";
import { ToolsMegaMenu } from "./tools-mega-menu";
import { TOOLS } from "@/lib/tools";

const NAV = [
  { href: "/pricing", label: "Pricing" },
  { href: "/library", label: "My files" },
  { href: "/download", label: "Get the app" },
  { href: "/privacy", label: "Privacy" },
];

export function openCommandPalette() {
  window.dispatchEvent(new Event("deftly:command"));
}

function Avatar({ name, photo }: { name: string; photo: string | null }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element -- provider avatar URLs are arbitrary hosts
    return <img src={photo} alt="" className="h-8 w-8 rounded-full object-cover" referrerPolicy="no-referrer" />;
  }
  return <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-[13px] font-medium text-ink">{name.slice(0, 1).toUpperCase()}</span>;
}

function AccountButton() {
  const { user, loading, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  if (loading) return <span className="skeleton h-8 w-16" />;
  if (!user) {
    return (
      <Link href="/sign-in" data-testid="header-sign-in" className="rounded-[8px] px-3 py-1.5 text-sm text-ink-2 transition-colors hover:text-ink">
        Sign in
      </Link>
    );
  }
  const name = user.displayName || user.email || "You";
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-full transition-opacity hover:opacity-80" aria-label="Account menu" data-testid="account-menu">
        <Avatar name={name} photo={user.photoURL} />
      </button>
      {open && (
        <div className="glass absolute end-0 top-11 z-50 w-64 rounded-[12px] p-1" onMouseLeave={() => setOpen(false)}>
          <div className="px-3 py-2">
            <p className="truncate text-sm font-medium text-ink">{user.displayName || "Your account"}</p>
            <p className="truncate text-xs text-ink-2">{user.email}</p>
          </div>
          <Link href="/account" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-[8px] px-3 py-2 text-sm text-ink hover:bg-surface-2">
            <UserRound className="h-4 w-4 text-ink-3" strokeWidth={1.5} /> Account & settings
          </Link>
          <button type="button" onClick={() => (setOpen(false), void signOut())} className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-sm text-danger hover:bg-surface-2">
            <LogOut className="h-4 w-4" strokeWidth={1.5} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- close the mobile menu on navigation
  useEffect(() => setMenu(false), [pathname]);

  return (
    <header className="wrap pointer-events-none sticky top-0 z-40 h-0 !px-3 pt-3 sm:!px-5 lg:!px-[5vw] [&>*]:pointer-events-auto">
      <div
        className={cn(
          "relative flex h-14 items-center gap-2 rounded-[14px] bg-surface ps-4 pe-2 transition-shadow duration-150",
          scrolled || menu ? "shadow-[0_0_0_1px_var(--line),0_8px_24px_rgb(0_0_0/0.06)]" : "shadow-[0_0_0_1px_var(--line)]",
        )}
      >
        <Link href="/" aria-label="Deftly home" className="me-4 rounded-[8px]">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
          <ToolsMegaMenu />
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn("rounded-[8px] px-3 py-1.5 text-sm transition-colors", pathname.startsWith(n.href) ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink")}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden h-8 w-48 items-center gap-2 rounded-[8px] border border-line bg-paper px-2.5 text-sm text-ink-3 transition-colors hover:border-line-strong sm:flex"
            aria-label="Search tools"
          >
            <Search className="h-4 w-4" strokeWidth={1.5} />
            <span>Search</span>
            <kbd className="ms-auto rounded-[4px] border border-line bg-surface px-1 font-mono text-[11px] text-ink-3">⌘K</kbd>
          </button>
          <ThemeMenu />
          <AccountButton />
          <button type="button" className="grid h-9 w-9 place-items-center rounded-[8px] text-ink md:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((v) => !v)} data-testid="mobile-menu">
            {menu ? <X className="h-5 w-5" strokeWidth={1.5} /> : <Menu className="h-5 w-5" strokeWidth={1.5} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {menu && (
          <motion.nav
            aria-label="Mobile"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="glass mt-2 max-h-[calc(100dvh-88px)] overflow-y-auto rounded-[14px] p-1 md:hidden"
          >
            <p className="px-4 pb-1 pt-3 text-[13px] text-ink-3">Tools</p>
            <ul className="grid grid-cols-2 gap-1 px-1 pb-2">
              {TOOLS.map((t, i) => {
                const Icon = TOOL_ICONS[t.id];
                return (
                  <motion.li key={t.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.02 * i, duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
                    <Link href={`/tools/${t.slug}`} className="flex items-center gap-2.5 rounded-[10px] p-2 text-sm text-ink hover:bg-surface-2">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-white" style={{ background: TOOL_COLORS[t.id] }}>
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <span className="truncate">{t.name}</span>
                    </Link>
                  </motion.li>
                );
              })}
            </ul>
            <div className="mx-3 border-t border-line" />
            <Link href="/tools" className="block rounded-[10px] px-4 py-3 text-[15px] text-ink hover:bg-surface-2">
              All tools
            </Link>
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="block rounded-[10px] px-4 py-3 text-[15px] text-ink hover:bg-surface-2">
                {n.label}
              </Link>
            ))}
            <button type="button" onClick={openCommandPalette} className="block w-full rounded-[10px] px-4 py-3 text-start text-[15px] text-ink hover:bg-surface-2">
              Search tools
            </button>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
