"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_PUBLIC_CONFIG, type PublicConfig } from "@/lib/config-schema";

const Ctx = createContext<{ config: PublicConfig; loaded: boolean }>({ config: DEFAULT_PUBLIC_CONFIG, loaded: false });

/** Remote config from /api/v1/config (admin-controlled). Falls back to safe defaults offline. */
export function ConfigProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ config: DEFAULT_PUBLIC_CONFIG, loaded: false });
  useEffect(() => {
    let alive = true;
    fetch("/api/v1/config", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((config: PublicConfig) => alive && setState({ config, loaded: true }))
      .catch(() => alive && setState((s) => ({ ...s, loaded: true })));
    return () => {
      alive = false;
    };
  }, []);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useConfig = () => useContext(Ctx);
/** What people may do on boards, set in the dashboard. */
export const useBoardOptions = () => useContext(Ctx).config.boards;
