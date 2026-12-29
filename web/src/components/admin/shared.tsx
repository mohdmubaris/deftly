"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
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

/** Loads a resource once (and on `reload()`), surfacing errors as toasts. */
export function useAdminResource<T>(path: string) {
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
