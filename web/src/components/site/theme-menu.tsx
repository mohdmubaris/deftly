"use client";
import { Check, Lock, Monitor, Moon, Palette, Pipette, Sun } from "lucide-react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ACCENTS, THEME_MODES, type ThemeMode } from "@/lib/accent";
import { useAuth } from "@/lib/client/auth";
import { haptic } from "@/lib/client/haptics";
import { useTheme } from "@/lib/client/theme";
import { cn } from "@/lib/utils/cn";

const MODE_ICON = { system: Monitor, light: Sun, dark: Moon } as const;
const MODE_LABEL: Record<ThemeMode, string> = { system: "System", light: "Light", dark: "Dark" };

/** Light/dark/system for everyone; colour themes only for signed-in people (`modesOnly` hides them, e.g. in the header). */
export function AppearancePicker({ compact, modesOnly }: { compact?: boolean; modesOnly?: boolean }) {
  const { mode, accent, customColor, setMode, setAccent, setCustomColor } = useTheme();
  const { user, loading } = useAuth();
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-xs text-ink-3">Appearance</p>
        <div className="grid grid-cols-3 gap-1.5 rounded-[18px] bg-surface-2 p-1">
          {THEME_MODES.map((m) => {
            const Icon = MODE_ICON[m];
            return (
              <button
                key={m}
                type="button"
                data-testid={`theme-${m}`}
                aria-pressed={mode === m}
                onClick={() => {
                  haptic("tick");
                  setMode(m);
                }}
                className={cn("flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-[14px] text-sm font-semibold transition", mode === m ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink")}
              >
                <Icon className="h-4 w-4" />
                {MODE_LABEL[m]}
              </button>
            );
          })}
        </div>
      </div>
      {modesOnly ? (
        <Link
          href={user ? "/account#appearance" : "/sign-in?next=/account%23appearance"}
          data-testid="accent-link"
          className="flex items-center gap-3 rounded-[18px] bg-surface-2 p-3 text-sm text-ink-2 transition hover:text-ink"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[12px] border border-line bg-surface text-ink-2">{user ? <Palette className="h-4 w-4" strokeWidth={1.5} /> : <Lock className="h-4 w-4" strokeWidth={1.5} />}</span>
          <span>{user ? "Choose your accent colour in Account settings" : "Sign in to choose your accent colour"}</span>
        </Link>
      ) : !user ? (
        <div data-testid="accent-locked" className="rounded-[18px] bg-surface-2 p-3">
          <p className="mb-2 text-xs text-ink-3">Colour</p>
          <div className="flex items-center gap-2" aria-hidden>
            {ACCENTS.slice(0, 6).map((a) => (
              <span key={a.id} className="h-6 w-6 rounded-full opacity-60" style={{ background: a.hex }} />
            ))}
            <span className="grid h-6 w-6 place-items-center rounded-full bg-surface text-ink-2">
              <Lock className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2 text-sm text-ink-2">
            {loading ? "Checking your account" : "Sign in to choose your accent colour."}{" "}
            {!loading && (
              <Link href="/sign-in" className="font-semibold text-accent underline-offset-4 hover:underline">
                Sign in
              </Link>
            )}
          </p>
        </div>
      ) : (
      <div>
        <p className="mb-2 text-xs text-ink-3">Colour</p>
        <div className={cn("grid gap-2.5", compact ? "grid-cols-5" : "grid-cols-5 sm:grid-cols-10")}>
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              title={a.name}
              aria-label={`${a.name} colour`}
              aria-pressed={accent === a.id}
              data-testid={`accent-${a.id}`}
              onClick={() => {
                haptic("tick");
                setAccent(a.id);
              }}
              className="group relative grid aspect-square place-items-center rounded-full transition-opacity hover:opacity-85"
              style={{ background: a.hex }}
            >
              {accent === a.id && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
              <span className={cn("absolute -inset-1 rounded-full border-2 transition-opacity", accent === a.id ? "opacity-100" : "opacity-0")} style={{ borderColor: a.hex }} />
            </button>
          ))}
          <label
            title="Your own colour"
            data-testid="accent-custom"
            className="relative grid aspect-square cursor-pointer place-items-center rounded-full transition-opacity hover:opacity-85"
            style={{ background: accent === "custom" ? customColor : "conic-gradient(#e5243b, #f2601e, #d98e00, #0fa57a, #0a84ff, #5b4dff, #e5243b)" }}
          >
            {accent === "custom" ? <Check className="h-4 w-4" style={{ color: "var(--accent-ink)" }} strokeWidth={3} /> : <Pipette className="h-4 w-4 text-white drop-shadow" />}
            <span className={cn("absolute -inset-1 rounded-full border-2 border-accent transition-opacity", accent === "custom" ? "opacity-100" : "opacity-0")} />
            <input
              type="color"
              aria-label="Choose your own colour"
              value={customColor.toLowerCase()}
              onChange={(e) => setCustomColor(e.target.value.toUpperCase())}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-ink-3">Tap the rainbow swatch to pick any colour you like.</p>
      </div>
      )}
    </div>
  );
}

export function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={ref} className="sm:relative">
      <button
        type="button"
        aria-label="Light or dark mode"
        aria-expanded={open}
        data-testid="theme-menu"
        onClick={() => setOpen((v) => !v)}
        className="grid h-8 w-8 place-items-center rounded-[12px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
      >
        <Sun className="h-[18px] w-[18px] dark:hidden" strokeWidth={1.5} /><Moon className="hidden h-[18px] w-[18px] dark:block" strokeWidth={1.5} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="glass absolute inset-x-0 top-full z-50 mt-2 rounded-[24px] p-4 sm:inset-x-auto sm:end-0 sm:w-[320px]"
          >
            <AppearancePicker compact modesOnly />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
