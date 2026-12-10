"use client";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import { DEFAULT_ACCENT } from "@/lib/accent";
import { AuthProvider, useAuth } from "@/lib/client/auth";
import { ConfigProvider } from "@/lib/client/config";
import { ThemeProvider, useTheme } from "@/lib/client/theme";

function ThemedToaster() {
  const { resolved } = useTheme();
  return <Toaster position="top-center" theme={resolved} richColors closeButton />;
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

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ConfigProvider>
        <AuthProvider>
          <AccentGuard />
          {children}
          <ThemedToaster />
        </AuthProvider>
      </ConfigProvider>
    </ThemeProvider>
  );
}
