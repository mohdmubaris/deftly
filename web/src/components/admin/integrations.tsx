"use client";
import { CircleCheck, CircleX, ExternalLink, KeyRound, Plug, Plus, Trash } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { Switch } from "@/components/ui/switch";
import { ErrorNote, notifyError, Panel, useAdminApi, useAdminResource, when } from "./shared";

interface IntegrationView {
  id: string;
  name: string;
  usedFor: string;
  docsUrl: string | null;
  keyHint: string;
  configured: boolean;
  source: "dashboard" | "environment" | null;
  enabled: boolean;
  masked: string | null;
  custom: boolean;
  notes: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  lastTest: { ok: boolean; message: string; at: string } | null;
}

function IntegrationCard({ it, onChange }: { it: IntegrationView; onChange: () => void }) {
  const call = useAdminApi();
  const [key, setKey] = useState("");
  const [notes, setNotes] = useState(it.notes ?? "");
  const [editing, setEditing] = useState(!it.configured);
  const [busy, setBusy] = useState<null | "save" | "test" | "remove">(null);
  const fromDashboard = it.source === "dashboard";

  const save = async (patch: { secret?: string; enabled?: boolean }) => {
    setBusy("save");
    try {
      await call("/api/admin/integrations", { method: "PUT", body: { id: it.id, enabled: patch.enabled ?? it.enabled, secret: patch.secret || undefined, notes } });
      toast.success(patch.secret ? "Key saved and encrypted" : "Saved");
      setKey("");
      setEditing(false);
      onChange();
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card p-5" data-testid={`integration-${it.id}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[18px] ${it.configured ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-3"}`}>
          <Plug className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
            {it.name}
            {it.configured ? (
              <Badge tone="success">{it.source === "environment" ? "From server env" : it.enabled ? "Connected" : "Paused"}</Badge>
            ) : (
              <Badge tone="neutral">Not connected</Badge>
            )}
            {it.custom && <Badge tone="accent">Custom</Badge>}
          </p>
          <p className="text-sm text-ink-2">{it.usedFor}</p>
          {it.masked && <p className="mt-1 font-mono text-xs text-ink-3">Key: {it.masked}</p>}
          {it.updatedAt && <p className="text-xs text-ink-3">Updated {when(it.updatedAt)} by {it.updatedBy}</p>}
          {it.lastTest && (
            <p className={`mt-1 flex items-center gap-1 text-xs ${it.lastTest.ok ? "text-success" : "text-danger"}`}>
              {it.lastTest.ok ? <CircleCheck className="h-3.5 w-3.5" /> : <CircleX className="h-3.5 w-3.5" />} {it.lastTest.message} · {when(it.lastTest.at)}
            </p>
          )}
        </div>
        {it.docsUrl && (
          <a href={it.docsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
            Get a key <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {fromDashboard && (
        <div className="mt-4 border-t border-line pt-4">
          <Switch checked={it.enabled} onChange={(v) => save({ enabled: v })} label="Use this integration" description="Pause it without deleting the key." disabled={!!busy} />
        </div>
      )}

      {editing ? (
        <form
          className="mt-4 grid gap-3 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save({ secret: key, enabled: true });
          }}
        >
          <Field label={it.configured ? "Replace key" : "API key"} htmlFor={`key-${it.id}`} hint="Stored encrypted (AES-256-GCM). Only the last 4 characters are ever shown.">
            <Input id={`key-${it.id}`} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={it.keyHint} data-testid={`integration-key-${it.id}`} />
          </Field>
          <Field label="Notes (optional)" htmlFor={`notes-${it.id}`}>
            <Input id={`notes-${it.id}`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. billing account, limits" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!key || !!busy} data-testid={`integration-save-${it.id}`}>
              {busy === "save" ? <LensLoader size={18} /> : <KeyRound className="h-4 w-4" />} Save key
            </Button>
            {it.configured && (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button
            size="sm"
            variant="secondary"
            disabled={!!busy}
            data-testid={`integration-test-${it.id}`}
            onClick={async () => {
              setBusy("test");
              try {
                const r = await call<{ ok: boolean; message: string }>("/api/admin/integrations/test", { body: { id: it.id } });
                (r.ok ? toast.success : toast.error)(`${it.name}: ${r.message}`);
                onChange();
              } catch (e) {
                notifyError(e);
              } finally {
                setBusy(null);
              }
            }}
          >
            {busy === "test" ? <LensLoader size={18} /> : <CircleCheck className="h-4 w-4" />} Test connection
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            <KeyRound className="h-4 w-4" /> {fromDashboard ? "Replace key" : "Override with a key"}
          </Button>
          {fromDashboard && (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger"
              disabled={!!busy}
              onClick={async () => {
                if (!window.confirm(`Remove the ${it.name} key from the dashboard?`)) return;
                setBusy("remove");
                try {
                  await call(`/api/admin/integrations?id=${encodeURIComponent(it.id)}`, { method: "DELETE" });
                  toast.success("Key removed");
                  onChange();
                } catch (e) {
                  notifyError(e);
                } finally {
                  setBusy(null);
                }
              }}
            >
              <Trash className="h-4 w-4" /> Remove
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function AddCustom({ onAdded }: { onAdded: () => void }) {
  const call = useAdminApi();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ id: "", label: "", secret: "", notes: "" });
  if (!open)
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Add custom integration
      </Button>
    );
  return (
    <form
      className="card grid gap-3 p-5 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await call("/api/admin/integrations", { method: "PUT", body: { ...form, enabled: true } });
          toast.success("Integration added");
          setOpen(false);
          setForm({ id: "", label: "", secret: "", notes: "" });
          onAdded();
        } catch (err) {
          notifyError(err);
        }
      }}
    >
      <Field label="Name" htmlFor="ci-label">
        <Input id="ci-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Slack webhook" required />
      </Field>
      <Field label="ID (lowercase)" htmlFor="ci-id" hint="Used by developers to read the key in code.">
        <Input id="ci-id" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value.toLowerCase() })} placeholder="slack" pattern="[a-z0-9][a-z0-9_-]{1,40}" required />
      </Field>
      <Field label="Secret / API key" htmlFor="ci-secret" className="sm:col-span-2">
        <Input id="ci-secret" type="password" autoComplete="off" value={form.secret} onChange={(e) => setForm({ ...form, secret: e.target.value })} required />
      </Field>
      <Field label="Notes" htmlFor="ci-notes" className="sm:col-span-2">
        <Textarea id="ci-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm">
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function IntegrationsSection() {
  const { data, error, reload } = useAdminResource<{ integrations: IntegrationView[] }>("/api/admin/integrations");
  return (
    <div className="grid gap-4">
      <Panel
        title="Integrations & API keys"
        description="Connect the AI and data providers that power Snapdeft's AI features. Keys are encrypted before they're stored and never sent to apps or browsers. A key set here overrides the server environment variable."
        actions={<AddCustom onAdded={reload} />}
      >
        <ErrorNote error={error} />
        {!data ? (
          <div className="grid gap-3 lg:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-40 rounded-[24px]" />)}</div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {data.integrations.map((it) => (
              <IntegrationCard key={`${it.id}-${it.updatedAt}-${it.lastTest?.at}`} it={it} onChange={reload} />
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
