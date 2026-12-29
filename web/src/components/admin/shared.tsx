"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";

export type Role = "owner" | "admin";
export interface AdminMe {
  email: string;
  role: Role;
  backend: "firestore" | "memory";
  pushDelivery: "fcm" | "simulated";
  encryption: "configured" | "missing" | "development-key";
}

/** Fetch helper bound to the signed-in admin's token. */
export function useAdminApi() {
  const { getToken } = useAuth();
  return useCallback(<T,>(path: string, opts: { method?: string; body?: unknown } = {}) => api<T>(path, { ...opts, token: getToken }), [getToken]);
}

/** Stop refreshing when nobody has touched the page for this long, so a forgotten tab costs nothing. */
const IDLE_MS = 3 * 3600_000;

/**
 * Runs `fn` now and every `ms` while the tab is visible and in use. Pauses when hidden or idle and catches up on return.
 * `ms` of 0 turns it off; `skipFirst` leaves the first run to the caller.
 */
export function useVisiblePolling(fn: () => void, ms: number, resetKey = "", skipFirst = false) {
  const saved = useRef(fn);
  useEffect(() => {
    saved.current = fn;
  });
  useEffect(() => {
    if (!ms) return;
    let id: ReturnType<typeof setInterval> | null = null;
    let lastActive = Date.now();
    const stop = () => {
      if (id) clearInterval(id);
      id = null;
    };
    const start = (run = true) => {
      if (id || document.visibilityState === "hidden") return;
      if (run) saved.current();
      id = setInterval(() => (Date.now() - lastActive > IDLE_MS ? stop() : saved.current()), ms);
    };
    const onActive = () => {
      lastActive = Date.now();
      start();
    };
    const onVis = () => (document.visibilityState === "hidden" ? stop() : onActive());
    start(!skipFirst);
    document.addEventListener("visibilitychange", onVis);
    const events = ["pointermove", "pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, onActive, { passive: true }));
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
      events.forEach((e) => window.removeEventListener(e, onActive));
    };
  }, [ms, resetKey, skipFirst]);
}

/** Loads a resource (and again on `reload()`). With `every`, it also refreshes quietly while the page is open. */
export function useAdminResource<T>(path: string, every = 0) {
  const call = useAdminApi();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    call<T>(path)
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [call, path, n]);
  useVisiblePolling(
    () => {
      // A missed refresh keeps the last good data on screen; the next one catches up.
      call<T>(path)
        .then((d) => (setData(d), setError(null)))
        .catch(() => undefined);
    },
    every,
    path,
    true,
  );
  return { data, error, reload: () => setN((v) => v + 1), setData };
}

export function notifyError(e: unknown) {
  toast.error(e instanceof ApiClientError || e instanceof Error ? e.message : "Something went wrong.");
}

export function Panel({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-ink">{title}</h2>
          {description && <p className="mt-0.5 max-w-2xl text-sm text-ink-2">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return <p className="rounded-[18px] bg-danger/10 p-4 text-sm text-danger">{error}</p>;
}

export const when = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "—");
