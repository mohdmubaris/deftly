import { createPrivateKey } from "node:crypto";
import { z } from "zod";
import { assertOwner, requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { billingConfigSchema, getBillingConfig, saveBillingConfig, webCheckoutReady } from "@/lib/server/billing/config";
import { parseServiceAccount } from "@/lib/server/billing/google";
import { returnOrigin } from "@/lib/server/billing/service";
import { mask } from "@/lib/server/crypto";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { BILLING_SECRETS, saveIntegration } from "@/lib/server/integrations";
import { getSettings, saveSettings } from "@/lib/server/settings";
import { getStore } from "@/lib/server/store";

const SECRET_RULES: Record<string, { re?: RegExp; check?: (v: string) => string | undefined; message: string }> = {
  "stripe-secret-test": { re: /^(sk|rk)_test_[A-Za-z0-9]{10,}$/, message: "Use a test key (sk_test_… or a restricted rk_test_…)" },
  "stripe-secret-live": { re: /^(sk|rk)_live_[A-Za-z0-9]{10,}$/, message: "Use a live key (sk_live_… or a restricted rk_live_…)" },
  "stripe-webhook-test": { re: /^whsec_[A-Za-z0-9+/=]{10,}$/, message: "Webhook secrets start with whsec_" },
  "stripe-webhook-live": { re: /^whsec_[A-Za-z0-9+/=]{10,}$/, message: "Webhook secrets start with whsec_" },
  "paddle-api-test": { re: /^pdl_sdbx_apikey_[A-Za-z0-9_]{10,}$/, message: "Sandbox API keys start with pdl_sdbx_apikey_" },
  "paddle-api-live": { re: /^pdl_live_apikey_[A-Za-z0-9_]{10,}$/, message: "Live API keys start with pdl_live_apikey_" },
  "paddle-webhook-test": { re: /^[A-Za-z0-9_]{16,200}$/, message: "Paste the secret key of the notification destination" },
  "paddle-webhook-live": { re: /^[A-Za-z0-9_]{16,200}$/, message: "Paste the secret key of the notification destination" },
  "apple-iap-key": {
    check: (v) => {
      try {
        createPrivateKey(v);
        return undefined;
      } catch {
        return "Paste the whole .p8 file, including the BEGIN/END PRIVATE KEY lines";
      }
    },
    message: "",
  },
  "google-play-sa": {
    check: (v) => {
      try {
        parseServiceAccount(v);
        return undefined;
      } catch (e) {
        return (e as Error).message;
      }
    },
    message: "",
  },
  "google-rtdn-token": { re: /^[A-Za-z0-9_-]{24,200}$/, message: "Use 24+ letters, digits, - or _" },
};

const putSchema = z
  .object({
    config: billingConfigSchema.optional(),
    purchasesEnabled: z.boolean().optional(),
    secrets: z.partialRecord(z.enum(Object.keys(SECRET_RULES) as [string, ...string[]]), z.string().trim().min(8).max(10_000)).optional(),
  })
  .strict();

async function view(req: Request) {
  const [config, settings, recs] = await Promise.all([getBillingConfig(), getSettings(), getStore().listIntegrations()]);
  const byId = new Map(recs.map((r) => [r.id, r]));
  const secrets = BILLING_SECRETS.map((p) => {
    const rec = byId.get(p.id);
    const envVal = p.envFallback ? process.env[p.envFallback] : undefined;
    const structured = p.id === "apple-iap-key" || p.id === "google-play-sa";
    return {
      id: p.id,
      name: p.name,
      keyHint: p.keyHint,
      docsUrl: p.docsUrl,
      configured: Boolean(rec || envVal),
      source: rec ? "dashboard" : envVal ? "environment" : null,
      // Never the secret itself: last 4 characters, or for key files just a label.
      masked: rec ? (structured ? rec.notes || "Key file saved" : `••••${rec.last4}`) : envVal ? (structured ? "From server env" : mask(envVal)) : null,
      updatedAt: rec?.updatedAt ?? null,
      updatedBy: rec?.updatedBy ?? null,
    };
  });
  const origin = returnOrigin(req);
  return {
    config,
    purchasesEnabled: settings.plans.purchasesEnabled,
    currency: settings.plans.currency,
    plans: { plus: { monthly: settings.plans.plus.monthly, yearly: settings.plans.plus.yearly }, pro: { monthly: settings.plans.pro.monthly, yearly: settings.plans.pro.yearly } },
    webCheckoutReady: await webCheckoutReady(config),
    secrets,
    endpoints: {
      stripe: `${origin}/api/v1/billing/stripe/webhook`,
      paddle: `${origin}/api/v1/billing/paddle/webhook`,
      apple: `${origin}/api/v1/billing/apple/notifications`,
      google: `${origin}/api/v1/billing/google/rtdn`,
    },
  };
}

export const GET = route(async (req) => {
  assertOwner((await requireAdmin(req)).role);
  return Response.json(await view(req));
});

export const PUT = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  assertOwner(role);
  const body = parseWith(putSchema, await readJson(req, 60_000));
  for (const [id, value] of Object.entries(body.secrets ?? {}) as [string, string][]) {
    const rule = SECRET_RULES[id];
    const err = rule.check ? rule.check(value) : rule.re && !rule.re.test(value) ? rule.message : undefined;
    if (err) throw new ApiError("invalid_request", `${BILLING_SECRETS.find((s) => s.id === id)?.name}: ${err}`);
  }
  if (body.config) await saveBillingConfig(body.config);
  if (body.purchasesEnabled !== undefined) {
    const s = await getSettings();
    s.plans.purchasesEnabled = body.purchasesEnabled;
    await saveSettings(s);
  }
  for (const [id, value] of Object.entries(body.secrets ?? {}) as [string, string][]) {
    const name = BILLING_SECRETS.find((s) => s.id === id)!.name;
    const secret = id === "google-play-sa" ? JSON.stringify(JSON.parse(value)) : value;
    const notes = id === "google-play-sa" ? parseServiceAccount(value).client_email : id === "apple-iap-key" ? "Private key saved" : undefined;
    await saveIntegration({ id, label: name, secret, enabled: true, notes, custom: false }, user.email);
  }
  await audit(user.email, "billing.save", body.config?.gateway, {
    mode: body.config?.mode,
    purchasesEnabled: body.purchasesEnabled,
    secretsChanged: Object.keys(body.secrets ?? {}), // ids only, never values
  });
  return Response.json({ ok: true, ...(await view(req)) });
});

export const DELETE = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  assertOwner(role);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!BILLING_SECRETS.some((s) => s.id === id)) throw new ApiError("invalid_request", "Unknown key.");
  await getStore().removeIntegration(id);
  await audit(user.email, "billing.secret.delete", id);
  return Response.json({ ok: true, ...(await view(req)) });
});
