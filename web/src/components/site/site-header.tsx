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

const NAV = [
  { href: "/tools", label: "Tools" },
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
  return <span className="grid h-8 w-8 place-items-center rounded-full bg-accent text-sm font-bold text-accent-ink">{name.slice(0, 1).toUpperCase()}</span>;
}

function AccountButton() {
  const { user, loading, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  if (loading) return <span className="skeleton h-9 w-20 rounded-full" />;
  if (!user) {
    return (
      <ButtonLink href="/sign-in" size="sm" variant="primary" data-testid="header-sign-in">
        Sign in
      </ButtonLink>
    );
  }
  const name = user.displayName || user.email || "You";
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-full ring-accent/30 transition hover:ring-4" aria-label="Account menu" data-testid="account-menu">
        <Avatar name={name} photo={user.photoURL} />
      </button>
      {open && (
        <div className="glass absolute end-0 top-12 z-50 w-64 rounded-[22px] border border-line p-2" onMouseLeave={() => setOpen(false)}>
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink">{user.displayName || "Your account"}</p>
            <p className="truncate text-xs text-ink-2">{user.email}</p>
          </div>
          <Link href="/account" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-2">
            <UserRound className="h-4 w-4" /> Account & settings
          </Link>
          <button type="button" onClick={() => (setOpen(false), void signOut())} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-danger hover:bg-surface-2">
            <LogOut className="h-4 w-4" /> Sign out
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
    <header className="pointer-events-none sticky top-0 z-40 h-0 px-3 pt-3 sm:px-5 [&>*]:pointer-events-auto">
      <div
        className={cn(
          "glass mx-auto flex h-14 max-w-6xl items-center gap-2 rounded-full border border-line ps-3 pe-2 transition-all duration-300 sm:h-16 sm:ps-5",
          scrolled || menu ? "shadow-[0_18px_40px_-24px_rgb(0_0_0/0.35)]" : "shadow-[0_8px_24px_-20px_rgb(0_0_0/0.25)]",
        )}
      >
        <Link href="/" aria-label="Deftly home" className="me-2 rounded-xl">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn("rounded-full px-3.5 py-2 text-[15px] font-medium transition", pathname.startsWith(n.href) ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink")}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <button
            type="button"
            onClick={openCommandPalette}
            className="hidden h-10 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm text-ink-3 transition hover:text-ink sm:flex"
            aria-label="Search tools"
          >
            <Search className="h-4 w-4" />
            <span>Search</span>
            <kbd className="rounded-md bg-surface-2 px-1.5 font-mono text-[11px]">⌘K</kbd>
          </button>
          <ThemeMenu />
          <AccountButton />
          <button type="button" className="grid h-10 w-10 place-items-center rounded-full text-ink md:hidden" aria-label={menu ? "Close menu" : "Open menu"} aria-expanded={menu} onClick={() => setMenu((v) => !v)} data-testid="mobile-menu">
            {menu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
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
            className="glass mx-auto mt-2 max-w-6xl rounded-[22px] border border-line p-2 md:hidden"
          >
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="block rounded-xl px-4 py-3 text-base font-medium text-ink hover:bg-surface-2">
                {n.label}
              </Link>
            ))}
            <button type="button" onClick={openCommandPalette} className="block w-full rounded-xl px-4 py-3 text-start text-base font-medium text-ink hover:bg-surface-2">
              Search tools…
            </button>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
