import "server-only";
import { mask, open, seal } from "./crypto";
import { getStore, tryGetStore, type IntegrationRecord } from "./store";

export interface ProviderInfo {
  id: string;
  name: string;
  usedFor: string;
  docsUrl: string;
  envFallback?: string;
  keyHint: string;
}

/** Built-in providers. Admins can also add custom keys for future integrations. */
export const PROVIDERS: ProviderInfo[] = [
  { id: "anthropic", name: "Anthropic (Claude)", usedFor: "Chat with PDF, Arabic/English OCR, form auto-fill, summaries & action items", docsUrl: "https://console.anthropic.com/settings/keys", envFallback: "ANTHROPIC_API_KEY", keyHint: "sk-ant-…" },
  { id: "deepgram", name: "Deepgram", usedFor: "Transcription with speaker labels (recommended)", docsUrl: "https://console.deepgram.com/", envFallback: "DEEPGRAM_API_KEY", keyHint: "40-character key" },
  { id: "openai", name: "OpenAI", usedFor: "AI-generated backgrounds; optional transcription (Whisper)", docsUrl: "https://platform.openai.com/api-keys", envFallback: "OPENAI_API_KEY", keyHint: "sk-…" },
  { id: "elevenlabs", name: "ElevenLabs", usedFor: "Optional transcription (Scribe) with speaker labels", docsUrl: "https://elevenlabs.io/app/settings/api-keys", envFallback: "ELEVENLABS_API_KEY", keyHint: "xi-…" },
  { id: "removebg", name: "remove.bg", usedFor: "Background removal on the website", docsUrl: "https://www.remove.bg/dashboard#api-key", envFallback: "REMOVEBG_API_KEY", keyHint: "API key" },
  { id: "photoroom", name: "Photoroom", usedFor: "Alternative background removal on the website", docsUrl: "https://app.photoroom.com/api-dashboard", envFallback: "PHOTOROOM_API_KEY", keyHint: "API key" },
  { id: "serpapi", name: "SerpApi", usedFor: "Store prices for barcode price check (Google Shopping)", docsUrl: "https://serpapi.com/manage-api-key", envFallback: "SERPAPI_API_KEY", keyHint: "64-character key" },
];

/**
 * Payment secrets (dashboard → Payments). Stored with the same AES-256-GCM sealing but listed on the
 * Payments screen, not in Integrations. Env vars are fallbacks when nothing is saved in the dashboard.
 */
export const BILLING_SECRETS: ProviderInfo[] = [
  { id: "stripe-secret-test", name: "Stripe secret key (test)", usedFor: "Web checkout", docsUrl: "https://dashboard.stripe.com/test/apikeys", envFallback: "STRIPE_SECRET_KEY_TEST", keyHint: "sk_test_… or rk_test_…" },
  { id: "stripe-secret-live", name: "Stripe secret key (live)", usedFor: "Web checkout", docsUrl: "https://dashboard.stripe.com/apikeys", envFallback: "STRIPE_SECRET_KEY", keyHint: "sk_live_… or rk_live_…" },
  { id: "stripe-webhook-test", name: "Stripe webhook secret (test)", usedFor: "Webhook signatures", docsUrl: "https://dashboard.stripe.com/test/webhooks", envFallback: "STRIPE_WEBHOOK_SECRET_TEST", keyHint: "whsec_…" },
  { id: "stripe-webhook-live", name: "Stripe webhook secret (live)", usedFor: "Webhook signatures", docsUrl: "https://dashboard.stripe.com/webhooks", envFallback: "STRIPE_WEBHOOK_SECRET", keyHint: "whsec_…" },
  { id: "paddle-api-test", name: "Paddle API key (sandbox)", usedFor: "Web checkout", docsUrl: "https://sandbox-vendors.paddle.com/authentication-v2", envFallback: "PADDLE_API_KEY_TEST", keyHint: "pdl_sdbx_apikey_…" },
  { id: "paddle-api-live", name: "Paddle API key (live)", usedFor: "Web checkout", docsUrl: "https://vendors.paddle.com/authentication-v2", envFallback: "PADDLE_API_KEY", keyHint: "pdl_live_apikey_…" },
  { id: "paddle-webhook-test", name: "Paddle webhook secret (sandbox)", usedFor: "Webhook signatures", docsUrl: "https://sandbox-vendors.paddle.com/notifications", envFallback: "PADDLE_WEBHOOK_SECRET_TEST", keyHint: "pdl_ntfset_…" },
  { id: "paddle-webhook-live", name: "Paddle webhook secret (live)", usedFor: "Webhook signatures", docsUrl: "https://vendors.paddle.com/notifications", envFallback: "PADDLE_WEBHOOK_SECRET", keyHint: "pdl_ntfset_…" },
  { id: "apple-iap-key", name: "App Store Connect API key (.p8)", usedFor: "App Store purchases", docsUrl: "https://appstoreconnect.apple.com/access/integrations/api", envFallback: "APPLE_IAP_PRIVATE_KEY", keyHint: "-----BEGIN PRIVATE KEY-----" },
  { id: "google-play-sa", name: "Google Play service account (JSON)", usedFor: "Google Play purchases", docsUrl: "https://play.google.com/console/developers/api-access", envFallback: "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON", keyHint: "{ \"type\": \"service_account\", … }" },
  { id: "google-rtdn-token", name: "Play RTDN shared token", usedFor: "Pub/Sub push verification (alternative to OIDC)", docsUrl: "https://developer.android.com/google/play/billing/getting-ready#configure-rtdn", envFallback: "GOOGLE_RTDN_TOKEN", keyHint: "Random string ≥ 24 chars" },
];

export const isBillingSecret = (id: string) => BILLING_SECRETS.some((p) => p.id === id);
export const providerById = (id: string) => PROVIDERS.find((p) => p.id === id) ?? BILLING_SECRETS.find((p) => p.id === id);

export interface IntegrationView {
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
  lastTest: IntegrationRecord["lastTest"] | null;
}

/** Decrypted key for a provider: dashboard value (if enabled) first, then env fallback. */
export async function getSecret(id: string): Promise<string | null> {
  const rec = await tryGetStore()?.getIntegration(id).catch(() => null);
  if (rec) {
    if (!rec.enabled) return null;
    try {
      return open(rec.secret);
    } catch {
      console.error(`[snapdeft] could not decrypt key for ${id} — was SNAPDEFT_ENCRYPTION_KEY changed?`);
      return null;
    }
  }
  const envName = providerById(id)?.envFallback;
  return (envName && process.env[envName]) || null;
}

export async function configuredProviders(): Promise<Set<string>> {
  const out = new Set<string>();
  const recs = (await tryGetStore()?.listIntegrations().catch(() => [])) ?? [];
  const byId = new Map(recs.map((r) => [r.id, r]));
  for (const p of PROVIDERS) {
    const rec = byId.get(p.id);
    if (rec ? rec.enabled : Boolean(p.envFallback && process.env[p.envFallback])) out.add(p.id);
  }
  return out;
}

export async function listIntegrationViews(): Promise<IntegrationView[]> {
  const recs = await getStore().listIntegrations();
  const byId = new Map(recs.map((r) => [r.id, r]));
  const builtIns = PROVIDERS.map<IntegrationView>((p) => {
    const rec = byId.get(p.id);
    const envVal = p.envFallback ? process.env[p.envFallback] : undefined;
    return {
      id: p.id,
      name: p.name,
      usedFor: p.usedFor,
      docsUrl: p.docsUrl,
      keyHint: p.keyHint,
      configured: Boolean(rec || envVal),
      source: rec ? "dashboard" : envVal ? "environment" : null,
      enabled: rec ? rec.enabled : Boolean(envVal),
      masked: rec ? `••••${rec.last4}` : envVal ? mask(envVal) : null,
      custom: false,
      notes: rec?.notes ?? null,
      updatedAt: rec?.updatedAt ?? null,
      updatedBy: rec?.updatedBy ?? null,
      lastTest: rec?.lastTest ?? null,
    };
  });
  const customs = recs
    .filter((r) => r.custom)
    .map<IntegrationView>((r) => ({
      id: r.id, name: r.label, usedFor: "Custom integration", docsUrl: null, keyHint: "Secret value",
      configured: true, source: "dashboard", enabled: r.enabled, masked: `••••${r.last4}`, custom: true,
      notes: r.notes ?? null, updatedAt: r.updatedAt, updatedBy: r.updatedBy, lastTest: r.lastTest ?? null,
    }));
  return [...builtIns, ...customs];
}

export async function saveIntegration(input: { id: string; label: string; secret?: string; enabled: boolean; notes?: string; custom: boolean }, actor: string) {
  const store = getStore();
  const existing = await store.getIntegration(input.id);
  if (!existing && !input.secret) throw new Error("A key is required");
  const secret = input.secret ? seal(input.secret) : existing!.secret;
  const last4 = input.secret ? input.secret.slice(-4) : existing!.last4;
  await store.putIntegration({
    id: input.id,
    label: input.label,
    secret,
    last4,
    enabled: input.enabled,
    notes: input.notes,
    custom: input.custom,
    updatedAt: new Date().toISOString(),
    updatedBy: actor,
    lastTest: input.secret ? undefined : existing?.lastTest,
  });
}

/** Calls a cheap authenticated endpoint to check the key works. */
export async function testProvider(id: string, key: string): Promise<{ ok: boolean; message: string }> {
  const check = async (url: string, headers: Record<string, string>) => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (res.ok) return { ok: true, message: "Connected" };
    if (res.status === 401 || res.status === 403) return { ok: false, message: "The key was rejected (unauthorised)." };
    return { ok: false, message: `Provider responded with HTTP ${res.status}.` };
  };
  try {
    switch (id) {
      case "anthropic":
        return await check("https://api.anthropic.com/v1/models?limit=1", { "x-api-key": key, "anthropic-version": "2023-06-01" });
      case "openai":
        return await check("https://api.openai.com/v1/models", { Authorization: `Bearer ${key}` });
      case "deepgram":
        return await check("https://api.deepgram.com/v1/projects", { Authorization: `Token ${key}` });
      case "elevenlabs":
        return await check("https://api.elevenlabs.io/v1/user", { "xi-api-key": key });
      case "removebg":
        return await check("https://api.remove.bg/v1.0/account", { "X-Api-Key": key });
      case "serpapi":
        return await check(`https://serpapi.com/account.json?api_key=${encodeURIComponent(key)}`, {});
      default:
        return { ok: true, message: "Saved. This provider has no test endpoint — it will be checked on first use." };
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Network error" };
  }
}
