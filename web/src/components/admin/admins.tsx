"use client";
import { Crown, ShieldCheck, Trash, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ErrorNote, notifyError, Panel, useAdminApi, useAdminResource, when, type Role } from "./shared";

interface AdminRow {
  email: string;
  role: Role;
  addedBy: string;
  addedAt: string | null;
  removable: boolean;
}

export function AdminsSection({ role }: { role: Role }) {
  const call = useAdminApi();
  const { data, error, reload } = useAdminResource<{ admins: AdminRow[] }>("/api/admin/admins");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const owner = role === "owner";

  return (
    <Panel
      title="Dashboard access"
      description={
        <>
          Owners are set on the server (<code className="rounded bg-surface-2 px-1">SUPER_ADMIN_EMAILS</code>) and can&apos;t be removed here. Owners can give or take away
          dashboard access for anyone else. People must sign in with a verified email.
        </>
      }
    >
      <ErrorNote error={error} />
      {owner ? (
        <form
          className="mb-5 flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await call("/api/admin/admins", { body: { email } });
              setEmail("");
              toast.success("Access granted", { description: `${email} can now open the dashboard after signing in.` });
              reload();
            } catch (err) {
              notifyError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@example.com" className="max-w-sm flex-1" aria-label="Email to give access" data-testid="admin-add-email" />
          <Button type="submit" disabled={busy || !email} data-testid="admin-add-submit">
            <UserPlus className="h-4 w-4" /> Give access
          </Button>
        </form>
      ) : (
        <p className="mb-5 rounded-[18px] bg-surface-2 p-3 text-sm text-ink-2">Only owners can change who has access.</p>
      )}
      <ul className="divide-y divide-line" data-testid="admin-list">
        {(data?.admins ?? []).map((a) => (
          <li key={a.email} className="flex flex-wrap items-center gap-3 py-3">
            <span className={`grid h-10 w-10 place-items-center rounded-full ${a.role === "owner" ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-2"}`}>
              {a.role === "owner" ? <Crown className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-ink">{a.email}</p>
              <p className="text-xs text-ink-3">
                {a.role === "owner" ? "Owner · from server config" : `Added by ${a.addedBy} · ${when(a.addedAt)}`}
              </p>
            </div>
            <Badge tone={a.role === "owner" ? "accent" : "neutral"}>{a.role}</Badge>
            {owner && a.removable && (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger"
                onClick={async () => {
                  if (!window.confirm(`Remove dashboard access for ${a.email}?`)) return;
                  try {
                    await call(`/api/admin/admins?email=${encodeURIComponent(a.email)}`, { method: "DELETE" });
                    toast.success("Access removed");
                    reload();
                  } catch (err) {
                    notifyError(err);
                  }
                }}
              >
                <Trash className="h-4 w-4" /> Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
