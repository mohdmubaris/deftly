"use client";
import { Check, Pencil, RotateCcw, Send, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { LogoMark } from "@/components/site/logo";
import { ErrorNote, notifyError, Panel, useAdminApi, useAdminResource, when } from "./shared";

interface NotificationRecord {
  id?: string;
  at: string;
  by: string;
  title: string;
  body: string;
  audience: "all" | "ios" | "android";
  deeplink?: string | null;
  status: "sent" | "failed" | "simulated";
  error?: string;
  editedAt?: string | null;
  revokedAt?: string | null;
}

export function NotificationsSection() {
  const call = useAdminApi();
  const { data, error, reload } = useAdminResource<{ notifications: NotificationRecord[]; delivery: "fcm" | "simulated" }>("/api/admin/notifications", 15_000);
  const [form, setForm] = useState({ title: "", body: "", audience: "all" as NotificationRecord["audience"], deeplink: "" });
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const empty = { title: "", body: "", audience: "all" as NotificationRecord["audience"], deeplink: "" };

  const edit = (n: NotificationRecord) => {
    setEditing(n.id ?? null);
    setForm({ title: n.title, body: n.body, audience: n.audience, deeplink: n.deeplink ?? "" });
    document.getElementById("n-title")?.focus();
  };
  const stopEditing = () => {
    setEditing(null);
    setForm(empty);
  };
  const revoke = async (n: NotificationRecord, revoked: boolean) => {
    if (revoked && !window.confirm(`Revoke “${n.title}”? It disappears from the website bell within a few minutes. Phones that already showed it can't be reached.`)) return;
    try {
      await call("/api/admin/notifications", { method: "PATCH", body: { id: n.id, revoked } });
      if (editing === n.id) stopEditing();
      toast.success(revoked ? "Message revoked" : "Message is showing again");
      reload();
    } catch (e) {
      notifyError(e);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Panel title={editing ? "Edit message" : "Send a push notification"} description={editing ? "Changes show in the website bell within a few minutes. Phones that already showed this message keep the old text." : data?.delivery === "simulated" ? "Firebase isn't connected, so sends are simulated and only recorded below." : "Sent through Firebase Cloud Messaging to everyone who allowed notifications."}>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (editing) {
              setBusy(true);
              try {
                await call("/api/admin/notifications", { method: "PATCH", body: { id: editing, title: form.title, body: form.body, deeplink: form.deeplink.trim() || null } });
                toast.success("Changes saved");
                stopEditing();
                reload();
              } catch (err) {
                notifyError(err);
              } finally {
                setBusy(false);
              }
              return;
            }
            if (!window.confirm(`Send “${form.title}” to ${form.audience === "all" ? "all users" : `${form.audience} users`}?`)) return;
            setBusy(true);
            try {
              const r = await call<{ status: string }>("/api/admin/notifications", { body: { ...form, deeplink: form.deeplink.trim() || null } });
              toast.success(r.status === "simulated" ? "Recorded (simulated — Firebase not connected)" : "Notification sent");
              setForm({ title: "", body: "", audience: form.audience, deeplink: "" });
              reload();
            } catch (err) {
              notifyError(err);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Title" htmlFor="n-title" hint={`${form.title.length}/80`}>
            <Input id="n-title" maxLength={80} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="New: Wi-Fi QR cards" data-testid="push-title" />
          </Field>
          <Field label="Message" htmlFor="n-body" hint={`${form.body.length}/240`}>
            <Textarea id="n-body" maxLength={240} rows={3} required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Share your Wi-Fi with a printable QR card." data-testid="push-body" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Who gets it" htmlFor="n-aud">
              <Select id="n-aud" disabled={!!editing} value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as NotificationRecord["audience"] })}>
                <option value="all">Everyone signed in (apps and website)</option>
                <option value="ios">iPhone only</option>
                <option value="android">Android only</option>
              </Select>
            </Field>
            <Field label="Opens (optional)" htmlFor="n-link" hint="snapdeft://tool/qr or an https:// link">
              <Input id="n-link" value={form.deeplink} onChange={(e) => setForm({ ...form, deeplink: e.target.value })} placeholder="snapdeft://tool/qr" />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !form.title || !form.body} data-testid="push-send">
              {busy ? <LensLoader size={18} /> : editing ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />} {editing ? "Save changes" : "Send notification"}
            </Button>
            {editing && (
              <Button variant="secondary" onClick={stopEditing}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Panel>
      <div className="grid content-start gap-4">
        <div className="rounded-[24px] bg-[#0b0b0c] p-4">
          <p className="mb-2 text-center text-xs font-medium text-white/50">Preview</p>
          <div className="glass flex gap-3 rounded-[28px] border border-white/10 p-3 !bg-white/10 text-white">
            <LogoMark size={36} />
            <div className="min-w-0">
              <p className="flex justify-between gap-2 text-sm font-semibold">
                <span className="truncate">{form.title || "Notification title"}</span>
                <span className="shrink-0 text-xs font-normal text-white/50">now</span>
              </p>
              <p className="line-clamp-3 text-sm text-white/80">{form.body || "Your message appears here."}</p>
            </div>
          </div>
        </div>
        <Panel title="History">
          <ErrorNote error={error} />
          <ul className="grid gap-3" data-testid="push-history">
            {(data?.notifications ?? []).map((n, i) => (
              <li key={n.id ?? i} className="rounded-[18px] bg-surface-2 p-3" data-testid="push-item">
                <p className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                  <span className="truncate">{n.title}</span>
                  <Badge tone={n.revokedAt ? "neutral" : n.status === "sent" ? "success" : n.status === "failed" ? "danger" : "neutral"}>{n.revokedAt ? "revoked" : n.status}</Badge>
                </p>
                <p className="text-sm text-ink-2">{n.body}</p>
                <p className="mt-1 text-xs text-ink-3">
                  {n.audience} · {when(n.at)} · {n.by}
                  {n.editedAt && " · edited"}
                </p>
                {n.id && n.status !== "failed" && (
                  <div className="mt-2 flex gap-1">
                    {!n.revokedAt && (
                      <Button size="sm" variant="ghost" onClick={() => edit(n)}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => void revoke(n, !n.revokedAt)}>
                      {n.revokedAt ? <RotateCcw className="h-3.5 w-3.5" /> : <Undo2 className="h-3.5 w-3.5" />} {n.revokedAt ? "Show again" : "Revoke"}
                    </Button>
                  </div>
                )}
              </li>
            ))}
            {data && data.notifications.length === 0 && <li className="text-sm text-ink-3">Nothing sent yet.</li>}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
