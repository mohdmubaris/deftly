"use client";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Toaster } from "sonner";
import { DEFAULT_ACCENT } from "@/lib/accent";
import { AuthProvider, useAuth } from "@/lib/client/auth";
import { ConfigProvider } from "@/lib/client/config";
import { ThemeProvider, useTheme } from "@/lib/client/theme";

const PHONE = "(max-width: 767px)";
const isPhone = () => window.matchMedia(PHONE).matches;
const watchPhone = (cb: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

function ThemedToaster() {
  const { resolved } = useTheme();
  const phone = useSyncExternalStore(watchPhone, isPhone, () => false);
  // Phones: messages sit just above the bottom bar, near the thumb. Larger screens keep them at the top.
  const above = { bottom: "calc(env(safe-area-inset-bottom) + 100px)" };
  return (
    <Toaster
      position={phone ? "bottom-center" : "top-center"}
      offset={phone ? above : undefined}
      mobileOffset={phone ? above : undefined}
      style={{ "--border-radius": "20px" } as React.CSSProperties}
      theme={resolved}
      richColors
      closeButton
    />
  );
}

/** Colour themes are a signed-in perk: signed-out visitors always see the default red. */
function AccentGuard() {
  const { user, loading } = useAuth();
  const { accent, setAccent } = useTheme();
  useEffect(() => {
    if (!loading && !user && accent !== DEFAULT_ACCENT) setAccent(DEFAULT_ACCENT);
  }, [loading, user, accent, setAccent]);
  return null;
}

/** iPhones ignore "no zoom" page settings for pinching, so the gesture is stopped here. */
function NoPageZoom() {
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    const events = ["gesturestart", "gesturechange"];
    events.forEach((n) => document.addEventListener(n, stop, { passive: false }));
    return () => events.forEach((n) => document.removeEventListener(n, stop));
  }, []);
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ConfigProvider>
        <AuthProvider>
          <AccentGuard />
          <NoPageZoom />
          {children}
          <ThemedToaster />
        </AuthProvider>
      </ConfigProvider>
    </ThemeProvider>
  );
}
