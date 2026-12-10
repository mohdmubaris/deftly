"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  ACCENT_STORAGE_KEY,
  CUSTOM_ACCENT_STORAGE_KEY,
  DEFAULT_ACCENT,
  DEFAULT_CUSTOM_ACCENT,
  inkOn,
  isAccentId,
  isHexColor,
  isThemeMode,
  THEME_STORAGE_KEY,
  type AccentId,
  type ThemeMode,
} from "@/lib/accent";

interface ThemeCtx {
  mode: ThemeMode;
  accent: AccentId;
  customColor: string;
  resolved: "light" | "dark";
  setMode: (m: ThemeMode) => void;
  setAccent: (a: AccentId) => void;
  /** Pick any colour as the theme (switches the accent to "custom"). */
  setCustomColor: (hex: string) => void;
}
const Ctx = createContext<ThemeCtx | null>(null);

const systemDark = () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;

function apply(mode: ThemeMode, accent: AccentId, custom: string) {
  const d = document.documentElement;
  const dark = mode === "dark" || (mode === "system" && systemDark());
  d.classList.toggle("dark", dark);
  d.dataset.accent = accent;
  d.dataset.theme = mode;
  if (accent === "custom") {
    d.style.setProperty("--accent", custom);
    d.style.setProperty("--accent-ink", inkOn(custom));
  } else {
    d.style.removeProperty("--accent");
    d.style.removeProperty("--accent-ink");
  }
  return dark ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [accent, setAccentState] = useState<AccentId>(DEFAULT_ACCENT);
  const [customColor, setCustomState] = useState(DEFAULT_CUSTOM_ACCENT);
  const [resolved, setResolved] = useState<"light" | "dark">("light");

  useEffect(() => {
    const m = localStorage.getItem(THEME_STORAGE_KEY);
    const a = localStorage.getItem(ACCENT_STORAGE_KEY);
    const c = localStorage.getItem(CUSTOM_ACCENT_STORAGE_KEY);
    const mm = isThemeMode(m) ? m : "system";
    const cc = isHexColor(c) ? c : DEFAULT_CUSTOM_ACCENT;
    const aa = isAccentId(a) ? a : DEFAULT_ACCENT;
    /* eslint-disable react-hooks/set-state-in-effect -- hydrate from storage written by the pre-paint script */
    setModeState(mm);
    setAccentState(aa);
    setCustomState(cc);
    setResolved(apply(mm, aa, cc));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setResolved(apply("system", accent, customColor));
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [mode, accent, customColor]);

  const setMode = useCallback(
    (m: ThemeMode) => {
      localStorage.setItem(THEME_STORAGE_KEY, m);
      setModeState(m);
      setResolved(apply(m, accent, customColor));
    },
    [accent, customColor],
  );
  const setAccent = useCallback(
    (a: AccentId) => {
      localStorage.setItem(ACCENT_STORAGE_KEY, a);
      setAccentState(a);
      setResolved(apply(mode, a, customColor));
    },
    [mode, customColor],
  );
  const setCustomColor = useCallback(
    (hex: string) => {
      if (!isHexColor(hex)) return;
      localStorage.setItem(CUSTOM_ACCENT_STORAGE_KEY, hex);
      localStorage.setItem(ACCENT_STORAGE_KEY, "custom");
      setCustomState(hex);
      setAccentState("custom");
      setResolved(apply(mode, "custom", hex));
    },
    [mode],
  );

  return <Ctx.Provider value={{ mode, accent, customColor, resolved, setMode, setAccent, setCustomColor }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTheme must be used inside <ThemeProvider>");
  return c;
}
