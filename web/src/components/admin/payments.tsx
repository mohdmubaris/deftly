"use client";
import { Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import type { BillingConfig, PriceSlot } from "@/lib/server/billing/config";
import { ErrorNote, notifyError, Panel, useAdminApi, useAdminResource, when } from "./shared";

interface Secret {
  id: string;
  name: string;
  keyHint: string;
  docsUrl: string | null;
  configured: boolean;
  source: "dashboard" | "environment" | null;
  masked: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}
interface View {
  config: BillingConfig;
  purchasesEnabled: boolean;
  currency: string;
  plans: Record<"plus" | "pro", { monthly: number; yearly: number }>;
  webCheckoutReady: boolean;
  secrets: Secret[];
  endpoints: Record<"stripe" | "paddle" | "apple" | "google", string>;
}

const SLOTS: { id: PriceSlot; label: string }[] = [
  { id: "plus.month", label: "Plus, monthly" },
  { id: "plus.year", label: "Plus, yearly" },
  { id: "pro.month", label: "Pro, monthly" },
  { id: "pro.year", label: "Pro, yearly" },
  { id: "credits", label: "Credit pack (one-off)" },
];

function Endpoint({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[10px] bg-surface-2 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-3">{label}</p>
        <p className="truncate font-mono text-[13px] text-ink">{url}</p>
      </div>
      <Button size="icon" variant="ghost" aria-label={`Copy ${label}`} onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success("Copied"))}>
        <Copy className="h-4 w-4" />
      </Button>
    </div>
  );
}

export function PaymentsSection() {
  const { data, error, setData } = useAdminResource<View>("/api/admin/billing");
  if (error) return <ErrorNote error={error} />;
  if (!data) return <div className="skeleton h-80" />;
  return <Editor key={JSON.stringify(data.config)} data={data} onSaved={setData} />;
}

function SecretField({ s, onSaved }: { s: Secret; onSaved: (v: View) => void }) {
  const call = useAdminApi();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const file = s.id === "apple-iap-key" || s.id === "google-play-sa";
  const save = async () => {
    setBusy(true);
    try {
      onSaved(await call<View>("/api/admin/billing", { method: "PUT", body: { secrets: { [s.id]: value } } }));
      setValue("");
      toast.success(`${s.name} saved and encrypted`);
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Remove ${s.name}?`)) return;
    try {
      onSaved(await call<View>(`/api/admin/billing?id=${s.id}`, { method: "DELETE" }));
    } catch (e) {
      notifyError(e);
    }
  };
  return (
    <div className="border-t border-line py-4 first:border-0 first:pt-0" data-testid={`secret-${s.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`sec-${s.id}`} className="text-sm font-medium text-ink">
          {s.name}
        </label>
        <Badge tone={s.configured ? "success" : "neutral"}>{s.configured ? "Saved" : "Not set"}</Badge>
        {s.masked && <span className="readout">{s.masked}</span>}
        {s.docsUrl && (
          <a href={s.docsUrl} target="_blank" rel="noopener noreferrer" className="ms-auto inline-flex items-center gap-1 text-[13px] text-ink-2 hover:text-ink">
            Where to find it <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
      <div className="mt-2 flex items-start gap-2">
        {file ? (
          <Textarea id={`sec-${s.id}`} rows={3} autoComplete="off" spellCheck={false} placeholder={s.keyHint} value={value} onChange={(e) => setValue(e.target.value)} className="font-mono text-[13px]" />
        ) : (
          <Input id={`sec-${s.id}`} type="password" autoComplete="off" placeholder={s.configured ? "Paste a new key to replace it" : s.keyHint} value={value} onChange={(e) => setValue(e.target.value)} />
        )}
        <Button size="sm" className="h-11" disabled={!value.trim() || busy} onClick={save}>
          Save
        </Button>
        {s.source === "dashboard" && (
          <Button size="sm" variant="ghost" className="h-11" onClick={remove}>
            Remove
          </Button>
        )}
      </div>
      {s.updatedAt && <p className="mt-1 text-xs text-ink-3">Updated {when(s.updatedAt)} by {s.updatedBy}</p>}
    </div>
  );
}

function Editor({ data, onSaved }: { data: View; onSaved: (v: View) => void }) {
  const call = useAdminApi();
  const [c, setC] = useState<BillingConfig>(data.config);
  const [busy, setBusy] = useState(false);
  const edit = (fn: (d: BillingConfig) => void) => setC((cur) => {
    const next = structuredClone(cur);
    fn(next);
    return next;
  });
  const put = async (body: object, message: string) => {
    setBusy(true);
    try {
      onSaved(await call<View>("/api/admin/billing", { method: "PUT", body }));
      toast.success(message);
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const web = c.gateway === "none" ? null : c.gateway;
  const secret = (id: string) => data.secrets.filter((s) => s.id === id).map((s) => <SecretField key={s.id} s={s} onSaved={onSaved} />);
  const dirty = JSON.stringify(c) !== JSON.stringify(data.config);
  const price = (slot: PriceSlot) => {
    if (slot === "credits") return c.creditPack.price;
    const [plan, period] = slot.split(".") as ["plus" | "pro", "month" | "year"];
    return data.plans[plan][period === "month" ? "monthly" : "yearly"];
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pb-20" data-testid="admin-payments">
      <Panel
        title="Selling plans"
        description="Turn this on when at least one place to buy is ready: the website below, or the products in App Store Connect and Google Play."
        actions={<Badge tone={data.webCheckoutReady ? "success" : "warning"}>{data.webCheckoutReady ? "Website checkout ready" : "Website checkout not ready"}</Badge>}
      >
        <Switch checked={data.purchasesEnabled} disabled={busy} onChange={(v) => put({ purchasesEnabled: v }, v ? "Plans are on sale" : "Plans are off sale")} label="Sell plans" description="When off, upgrade buttons say “Coming soon”." />
      </Panel>

      <Panel title="Website checkout" description="Paddle is the seller of record: it charges, files and pays sales tax and VAT for you. With Stripe you sell directly; Stripe Tax calculates the tax, and you register and file it yourself.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Payment provider" htmlFor="pay-gw">
            <Select id="pay-gw" value={c.gateway} onChange={(e) => edit((d) => void (d.gateway = e.target.value as BillingConfig["gateway"]))}>
              <option value="none">None (apps only)</option>
              <option value="paddle">Paddle</option>
              <option value="stripe">Stripe</option>
            </Select>
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium text-ink">Mode</p>
            <Segmented ariaLabel="Mode" value={c.mode} onChange={(v) => edit((d) => void (d.mode = v))} options={[{ value: "test", label: "Test" }, { value: "live", label: "Live" }]} className="w-fit" />
          </div>
        </div>
        {web && (
          <>
            <div className="mt-6 border-t border-line pt-6">
              {web === "paddle" ? secret(`paddle-api-${c.mode}`) : secret(`stripe-secret-${c.mode}`)}
              {web === "paddle" ? secret(`paddle-webhook-${c.mode}`) : secret(`stripe-webhook-${c.mode}`)}
              {web === "paddle" && (
                <Field label="Client-side token" htmlFor="pay-client" hint="Public by design: it can only open checkouts">
                  <Input id="pay-client" value={c.mode === "live" ? c.paddle.clientTokenLive : c.paddle.clientTokenTest} placeholder={c.mode === "live" ? "live_…" : "test_…"} onChange={(e) => edit((d) => void (d.paddle[c.mode === "live" ? "clientTokenLive" : "clientTokenTest"] = e.target.value.trim()))} />
                </Field>
              )}
            </div>
            <div className="mt-6 border-t border-line pt-6">
              <p className="text-sm font-medium text-ink">Price IDs</p>
              <p className="mt-0.5 text-sm text-ink-2">Create these prices in {web === "paddle" ? "Paddle" : "Stripe"} with the same amounts as here, then paste their IDs.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {SLOTS.map((s) => (
                  <Field key={s.id} label={`${s.label} · ${price(s.id)} ${data.currency}`} htmlFor={`price-${s.id}`}>
                    <Input id={`price-${s.id}`} className="font-mono text-[13px]" placeholder={web === "paddle" ? "pri_…" : "price_…"} value={c[web][c.mode][s.id]} onChange={(e) => edit((d) => void (d[web][d.mode][s.id] = e.target.value.trim()))} />
                  </Field>
                ))}
              </div>
            </div>
            <div className="mt-6">
              <Endpoint label={`Webhook address to add in ${web === "paddle" ? "Paddle" : "Stripe"}`} url={data.endpoints[web]} />
            </div>
          </>
        )}
      </Panel>

      <Panel title="Credit pack" description="Extra AI credits people can buy once. They're used after the daily or monthly credits run out and don't expire.">
        <div className="grid gap-5 sm:grid-cols-[1.4fr_1fr_1fr]">
          <Switch checked={c.creditPack.enabled} onChange={(v) => edit((d) => void (d.creditPack.enabled = v))} label="Sell a credit pack" />
          <Field label="Credits" htmlFor="pack-n">
            <Input id="pack-n" type="number" min={1} value={c.creditPack.credits} onChange={(e) => edit((d) => void (d.creditPack.credits = Number(e.target.value)))} />
          </Field>
          <Field label={`Price (${data.currency})`} htmlFor="pack-p">
            <Input id="pack-p" type="number" min={0} step="0.01" value={c.creditPack.price} onChange={(e) => edit((d) => void (d.creditPack.price = Number(e.target.value)))} />
          </Field>
        </div>
      </Panel>

      <Panel title="App Store" description="Apple collects the payment and the tax. These details let Deftly confirm each purchase with Apple.">
        {secret("apple-iap-key")}
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <Field label="Issuer ID" htmlFor="ap-iss"><Input id="ap-iss" value={c.apple.issuerId} onChange={(e) => edit((d) => void (d.apple.issuerId = e.target.value.trim()))} /></Field>
          <Field label="Key ID" htmlFor="ap-key"><Input id="ap-key" value={c.apple.keyId} onChange={(e) => edit((d) => void (d.apple.keyId = e.target.value.trim()))} /></Field>
          <Field label="Bundle ID" htmlFor="ap-bun"><Input id="ap-bun" value={c.apple.bundleId} onChange={(e) => edit((d) => void (d.apple.bundleId = e.target.value.trim()))} /></Field>
        </div>
        <div className="mt-4"><Endpoint label="Server notifications address for App Store Connect" url={data.endpoints.apple} /></div>
      </Panel>

      <Panel title="Google Play" description="Google collects the payment and the tax. These details let Deftly confirm each purchase with Google.">
        {secret("google-play-sa")}
        {secret("google-rtdn-token")}
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <Field label="Package name" htmlFor="gp-pkg"><Input id="gp-pkg" placeholder="app.deftly" value={c.google.packageName} onChange={(e) => edit((d) => void (d.google.packageName = e.target.value.trim()))} /></Field>
          <Field label="Pub/Sub audience" htmlFor="gp-aud"><Input id="gp-aud" value={c.google.rtdnAudience} onChange={(e) => edit((d) => void (d.google.rtdnAudience = e.target.value.trim()))} /></Field>
        </div>
        <div className="mt-4"><Endpoint label="Real-time notifications address for Pub/Sub" url={data.endpoints.google} /></div>
      </Panel>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface px-5 py-3">
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-2">
            <p className="me-auto text-sm text-ink-2">Unsaved changes</p>
            <Button size="sm" variant="ghost" onClick={() => setC(data.config)}>Discard</Button>
            <Button size="sm" disabled={busy} onClick={() => put({ config: c }, "Payment settings saved")} data-testid="payments-save">Save</Button>
          </div>
        </div>
      )}
    </div>
  );
}
