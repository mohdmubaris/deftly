"use client";
import { Ban, CircleCheck, Search, Trash } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ErrorNote, notifyError, Panel, useAdminApi, useVisiblePolling, when } from "./shared";

interface DirUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  providers: string[];
  disabled: boolean;
  emailVerified: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
  plan: { plan: "plus" | "pro"; source: string; expiresAt: string | null } | null;
}

export function UsersSection({ myEmail }: { myEmail: string }) {
  const call = useAdminApi();
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<DirUser[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** What the list on screen shows: the search used, and whether more pages were added. */
  const shown = useRef({ query: "", more: false });

  const load = async (append = false, query = q) => {
    setBusy(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (append && next) params.set("pageToken", next);
      const r = await call<{ users: DirUser[]; nextPageToken: string | null }>(`/api/admin/users?${params}`);
      setUsers((prev) => (append && prev ? [...prev, ...r.users] : r.users));
      setNext(r.nextPageToken);
      shown.current = { query, more: append };
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load(false, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial load only
  }, []);

  // Quiet refresh of the first page. Skipped once "more" is loaded, so the list never shrinks while you read it.
  useVisiblePolling(
    () => {
      const { query, more } = shown.current;
      if (more || busy) return;
      call<{ users: DirUser[]; nextPageToken: string | null }>(`/api/admin/users${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`)
        .then((r) => {
          if (shown.current.query !== query || shown.current.more) return;
          setUsers(r.users);
          setNext(r.nextPageToken);
          setError(null);
        })
        .catch(() => undefined);
    },
    15_000,
    "",
    true,
  );

  const setDisabled = async (u: DirUser, disabled: boolean) => {
    try {
      await call("/api/admin/users", { method: "PATCH", body: { uid: u.uid, disabled } });
      setUsers((list) => list?.map((x) => (x.uid === u.uid ? { ...x, disabled } : x)) ?? null);
      toast.success(disabled ? "Account disabled and signed out" : "Account enabled");
    } catch (e) {
      notifyError(e);
    }
  };
  const setPlan = async (u: DirUser, plan: "free" | "plus" | "pro") => {
    try {
      await call("/api/admin/users/plan", { method: "PUT", body: { uid: u.uid, plan, months: null } });
      setUsers((list) => list?.map((x) => (x.uid === u.uid ? { ...x, plan: plan === "free" ? null : { plan, source: "admin", expiresAt: null } } : x)) ?? null);
      toast.success(plan === "free" ? "Moved to Free" : `Gave ${plan === "plus" ? "Plus" : "Pro"} 🎁`);
    } catch (e) {
      notifyError(e);
    }
  };
  const remove = async (u: DirUser) => {
    if (!window.confirm(`Permanently delete ${u.email ?? u.uid}? This can't be undone.`)) return;
    try {
      await call(`/api/admin/users?uid=${encodeURIComponent(u.uid)}`, { method: "DELETE" });
      setUsers((list) => list?.filter((x) => x.uid !== u.uid) ?? null);
      toast.success("Account deleted");
    } catch (e) {
      notifyError(e);
    }
  };

  return (
    <Panel
      title="Users"
      description="Search by exact email, disable (signs them out everywhere) or delete accounts. Users' files are never on the server."
      actions={
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void load(false);
          }}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="email@example.com" className="h-10 ps-9" aria-label="Search users by email" data-testid="admin-user-search" />
          </div>
          <Button type="submit" size="sm" variant="secondary">
            Search
          </Button>
        </form>
      }
    >
      <ErrorNote error={error} />
      {users === null ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>
      ) : users.length === 0 ? (
        <p className="py-8 text-center text-ink-2">No users found.</p>
      ) : (
        <div className="-mx-5 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[720px] text-sm" data-testid="admin-users">
            <thead>
              <tr className="border-b border-line text-start text-xs text-ink-3">
                <th className="px-3 py-2 text-start font-semibold">User</th>
                <th className="px-3 py-2 text-start font-semibold">Plan</th>
                <th className="px-3 py-2 text-start font-semibold">Sign-in</th>
                <th className="px-3 py-2 text-start font-semibold">Created</th>
                <th className="px-3 py-2 text-start font-semibold">Last seen</th>
                <th className="px-3 py-2 text-end font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.uid} className="border-b border-line last:border-0">
                  <td className="px-3 py-3">
                    <p className="font-semibold text-ink">{u.displayName || "—"}</p>
                    <p className="text-ink-2">
                      {u.email ?? u.uid} {u.disabled && <Badge tone="danger">Disabled</Badge>} {!u.emailVerified && <Badge tone="warning">Unverified</Badge>}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <select
                      aria-label={`Plan for ${u.email ?? u.uid}`}
                      data-testid={`user-plan-${u.uid}`}
                      value={u.plan?.plan ?? "free"}
                      onChange={(e) => setPlan(u, e.target.value as "free" | "plus" | "pro")}
                      className="rounded-lg border border-line bg-surface px-2 py-1 text-sm text-ink"
                    >
                      <option value="free">Free</option>
                      <option value="plus">Plus</option>
                      <option value="pro">Pro</option>
                    </select>
                    {u.plan?.expiresAt && <p className="mt-1 text-xs text-ink-3">until {when(u.plan.expiresAt)}</p>}
                  </td>
                  <td className="px-3 py-3 text-ink-2">{u.providers.join(", ") || "—"}</td>
                  <td className="px-3 py-3 text-ink-2">{when(u.createdAt)}</td>
                  <td className="px-3 py-3 text-ink-2">{when(u.lastSignInAt)}</td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-1">
                      {u.email?.toLowerCase() !== myEmail.toLowerCase() && (
                        <Button size="sm" variant="ghost" onClick={() => setDisabled(u, !u.disabled)}>
                          {u.disabled ? <CircleCheck className="h-4 w-4" /> : <Ban className="h-4 w-4" />} {u.disabled ? "Enable" : "Disable"}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="text-danger" onClick={() => remove(u)} aria-label={`Delete ${u.email ?? u.uid}`}>
                        <Trash className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {next && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => load(true)} disabled={busy}>
          Load more
        </Button>
      )}
    </Panel>
  );
}
