import "server-only";
import { createPublicKey, sign as cryptoSign, timingSafeEqual, verify as cryptoVerify, type JsonWebKey } from "node:crypto";
import { ApiError } from "../http";
import { getSecret } from "../integrations";
import { getStore } from "../store";
import { appAccountTokenFor } from "./apple";
import { getBillingConfig, PRODUCT_IDS, planForProduct, SECRET_IDS } from "./config";
import { applySubscription, grantCreditPack, once, type SubscriptionState } from "./entitlements";
import { trySaveReceipt, type Payment } from "./receipts";
import { recordRevenue } from "./revenue";

/** Google Play Developer API with a service-account JWT (RS256 via node:crypto — no SDK). */
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
/** Secu28: fixed, never taken from the pasted key file, so it can't point the server elsewhere (SSRF, CWE-918). */
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export function parseServiceAccount(json: string): ServiceAccount {
  let sa: Partial<ServiceAccount> & { type?: string };
  try {
    sa = JSON.parse(json);
  } catch {
    throw new Error("The service account must be the JSON key file from Google Cloud.");
  }
  if (sa.type !== "service_account" || !sa.client_email || !sa.private_key?.includes("PRIVATE KEY")) throw new Error("That isn't a service account key file.");
  return sa as ServiceAccount;
}

/** Signed JWT assertion for the OAuth 2.0 JWT-bearer grant. */
export function serviceAccountAssertion(sa: ServiceAccount, scope: string, nowSec = Math.floor(Date.now() / 1000)): string {
  const header = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64u(JSON.stringify({ iss: sa.client_email, scope, aud: sa.token_uri ?? "https://oauth2.googleapis.com/token", iat: nowSec, exp: nowSec + 3600 }));
  const sig = cryptoSign("RSA-SHA256", Buffer.from(`${header}.${claims}`), sa.private_key);
  return `${header}.${claims}.${b64u(sig)}`;
}

const g = globalThis as unknown as { __snapdeftGoogleToken?: { email: string; token: string; exp: number } };

async function accessToken(): Promise<string> {
  const raw = await getSecret(SECRET_IDS.googleServiceAccount);
  if (!raw) throw new ApiError("provider_not_configured", "Google Play purchases aren't set up yet.");
  const sa = parseServiceAccount(raw);
  const c = g.__snapdeftGoogleToken;
  if (c && c.email === sa.client_email && c.exp > Date.now() + 60_000) return c.token;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: serviceAccountAssertion(sa, "https://www.googleapis.com/auth/androidpublisher") }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !j.access_token) throw new ApiError("provider_error", "Google Play couldn't confirm the purchase. Please try again.");
  g.__snapdeftGoogleToken = { email: sa.client_email, token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

async function play<T>(path: string, method: "GET" | "POST" = "GET"): Promise<T> {
  const res = await fetch(`${API}/${path}`, { method, headers: { Authorization: `Bearer ${await accessToken()}` }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 404 || res.status === 410) throw new ApiError("invalid_request", "Google Play doesn't recognise this purchase.");
  if (!res.ok) {
    console.error("[snapdeft] play api", res.status, path.split("/tokens/")[0]);
    throw new ApiError("provider_error", "Google Play couldn't confirm the purchase. Please try again.");
  }
  return (method === "GET" ? res.json() : Promise.resolve({})) as Promise<T>;
}

export interface PlaySubscriptionV2 {
  subscriptionState: string;
  linkedPurchaseToken?: string;
  acknowledgementState?: string;
  testPurchase?: object;
  externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
  lineItems?: { productId: string; expiryTime?: string; latestSuccessfulOrderId?: string; autoRenewingPlan?: { autoRenewEnabled?: boolean } }[];
}

const PLAY_ACTIVE = new Set(["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD", "SUBSCRIPTION_STATE_CANCELED"]);

/** Pure mapping. CANCELED means "won't renew" — access continues until expiryTime. */
export function stateFromPlaySubscription(sub: PlaySubscriptionV2, purchaseToken: string, now = new Date()): SubscriptionState | null {
  const item = sub.lineItems?.[0];
  const plan = planForProduct(item?.productId);
  if (!plan || !item) return null;
  const end = item.expiryTime ? new Date(item.expiryTime) : null;
  return {
    plan: plan.plan,
    interval: plan.interval,
    source: "play",
    active: PLAY_ACTIVE.has(sub.subscriptionState) && (!end || end.getTime() > now.getTime()),
    periodEnd: end,
    productId: item.productId,
    autoRenew: Boolean(item.autoRenewingPlan?.autoRenewEnabled) && sub.subscriptionState !== "SUBSCRIPTION_STATE_CANCELED",
    subscriptionId: purchaseToken,
    environment: sub.testPurchase ? "test" : "production",
  };
}

/** Google doesn't include the charged amount here, so the receipt points to Google's own. */
const paymentFromPlay = (transactionId: string, test: boolean, periodEnd: Date | null = null): Payment => ({
  source: "play",
  transactionId,
  periodStart: null,
  periodEnd: periodEnd?.toISOString() ?? null,
  amount: null,
  tax: null,
  currency: null,
  paidAt: new Date().toISOString(),
  test,
});

async function packageName() {
  const cfg = await getBillingConfig();
  if (!cfg.google.packageName) throw new ApiError("provider_not_configured", "Google Play purchases aren't set up yet.");
  return { cfg, pkg: encodeURIComponent(cfg.google.packageName) };
}

async function syncPlaySubscription(uid: string | null, purchaseToken: string, ackProductId?: string) {
  const { cfg, pkg } = await packageName();
  const sub = await play<PlaySubscriptionV2>(`${pkg}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`);
  const store = getStore();
  const owner = sub.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  let target = uid;
  if (uid && owner && owner !== appAccountTokenFor(uid)) throw new ApiError("forbidden", "This purchase belongs to a different Snapdeft account.");
  target ??= (await store.getBillingLink(`play:${purchaseToken}`)) ?? (sub.linkedPurchaseToken ? await store.getBillingLink(`play:${sub.linkedPurchaseToken}`) : null) ?? (owner ? await store.getBillingLink(`aat:${owner}`) : null);
  if (!target) return null;
  const linked = await store.getBillingLink(`play:${purchaseToken}`);
  if (uid && linked && linked !== uid) throw new ApiError("forbidden", "This purchase is already linked to a different Snapdeft account.");
  await store.putBillingLink(`play:${purchaseToken}`, target);
  const state = stateFromPlaySubscription(sub, purchaseToken);
  if (!state) throw new ApiError("invalid_request", "Unknown product.");
  const result = await applySubscription(target, state, cfg.graceDays);
  const order = sub.lineItems?.[0]?.latestSuccessfulOrderId;
  if (state.active && order) {
    await recordRevenue("play", state.productId, order);
    await trySaveReceipt(target, state.productId, paymentFromPlay(order, Boolean(sub.testPurchase), state.periodEnd), 0);
  }
  // Unacknowledged purchases are refunded by Google after 3 days.
  const productId = ackProductId ?? sub.lineItems?.[0]?.productId;
  if (sub.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING" && productId && state.active) {
    await play(`${pkg}/purchases/subscriptions/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:acknowledge`, "POST").catch((e) => console.error("[snapdeft] play acknowledge failed", (e as Error).message));
  }
  return { result, state };
}

async function grantPlayCredits(uid: string, productId: string, purchaseToken: string) {
  const { cfg, pkg } = await packageName();
  const p = await play<{ purchaseState?: number; consumptionState?: number; orderId?: string; purchaseType?: number; obfuscatedExternalAccountId?: string }>(
    `${pkg}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}`,
  );
  if (p.obfuscatedExternalAccountId && p.obfuscatedExternalAccountId !== appAccountTokenFor(uid)) throw new ApiError("forbidden", "This purchase belongs to a different Snapdeft account.");
  if (p.purchaseState !== 0) return false; // 0 = purchased, 1 = cancelled, 2 = pending
  await getStore().putBillingLink(`play:${purchaseToken}`, uid);
  const granted = await grantCreditPack(uid, cfg.creditPack.credits, `play:${p.orderId ?? purchaseToken}`, "play");
  await recordRevenue("play", productId, p.orderId ?? purchaseToken);
  if (p.orderId) await trySaveReceipt(uid, productId, paymentFromPlay(p.orderId, p.purchaseType === 0), cfg.creditPack.credits);
  // Consume so the pack can be bought again (no-op if the app already consumed it).
  if (p.consumptionState === 0) await play(`${pkg}/purchases/products/${encodeURIComponent(productId)}/tokens/${encodeURIComponent(purchaseToken)}:consume`, "POST").catch(() => undefined);
  return granted;
}

/** POST /billing/google/verify {productId, purchaseToken}. */
export async function verifyPlayPurchase(uid: string, productId: string, purchaseToken: string) {
  if (productId === PRODUCT_IDS.credits) return { kind: "credits" as const, granted: await grantPlayCredits(uid, productId, purchaseToken) };
  if (!planForProduct(productId)) throw new ApiError("invalid_request", "Unknown product.");
  const r = await syncPlaySubscription(uid, purchaseToken, productId);
  return { kind: "subscription" as const, result: r?.result ?? "kept", plan: r?.state.plan, active: r?.state.active ?? false, expiresAt: r?.state.periodEnd?.toISOString() ?? null };
}

// ───────── RTDN (Pub/Sub push) ─────────
const jwks = globalThis as unknown as { __snapdeftGoogleJwks?: { keys: Map<string, JsonWebKey>; exp: number } };

async function googleKey(kid: string): Promise<JsonWebKey | null> {
  const c = jwks.__snapdeftGoogleJwks;
  if (c && c.exp > Date.now() && c.keys.has(kid)) return c.keys.get(kid)!;
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs", { signal: AbortSignal.timeout(10_000) });
  const j = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
  jwks.__snapdeftGoogleJwks = { keys: new Map(j.keys.map((k) => [k.kid, k])), exp: Date.now() + 3600_000 };
  return jwks.__snapdeftGoogleJwks.keys.get(kid) ?? null;
}

/** Verifies a Google-signed OIDC token (Pub/Sub push auth). `getKey` is injectable for tests. */
export async function verifyGoogleOidc(token: string, audience: string, opts: { email?: string; getKey?: (kid: string) => Promise<JsonWebKey | null>; nowSec?: number } = {}): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString()) as { alg?: string; kid?: string };
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString()) as { iss?: string; aud?: string; exp?: number; email?: string; email_verified?: boolean };
    if (header.alg !== "RS256" || !header.kid) return false;
    const jwk = await (opts.getKey ?? googleKey)(header.kid);
    if (!jwk) return false;
    const ok = cryptoVerify("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"));
    const now = opts.nowSec ?? Math.floor(Date.now() / 1000);
    if (!ok || !claims.exp || claims.exp < now) return false;
    if (claims.iss !== "https://accounts.google.com" && claims.iss !== "accounts.google.com") return false;
    if (claims.aud !== audience) return false;
    if (opts.email && (claims.email !== opts.email || claims.email_verified !== true)) return false;
    return true;
  } catch {
    return false;
  }
}

/** Accepts either the Pub/Sub OIDC bearer token (preferred) or ?token=<shared secret>. */
export async function authorizeRtdn(req: Request): Promise<void> {
  const cfg = await getBillingConfig();
  const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (bearer && cfg.google.rtdnAudience && (await verifyGoogleOidc(bearer, cfg.google.rtdnAudience, { email: cfg.google.rtdnServiceAccount || undefined }))) return;
  const shared = await getSecret(SECRET_IDS.googleRtdnToken);
  const given = new URL(req.url).searchParams.get("token") ?? "";
  if (shared && given.length === shared.length && timingSafeEqual(Buffer.from(given), Buffer.from(shared))) return;
  throw new ApiError("unauthorized", "Unverified push.");
}

interface RtdnBody {
  message?: { data?: string; messageId?: string; message_id?: string };
}

export async function handleRtdn(body: RtdnBody): Promise<"processed" | "duplicate" | "ignored"> {
  const id = body.message?.messageId ?? body.message?.message_id;
  if (!body.message?.data || !id) return "ignored";
  let n: { packageName?: string; subscriptionNotification?: { purchaseToken: string; subscriptionId: string }; oneTimeProductNotification?: { purchaseToken: string; sku: string; notificationType: number } };
  try {
    n = JSON.parse(Buffer.from(body.message.data, "base64").toString("utf8"));
  } catch {
    return "ignored";
  }
  const cfg = await getBillingConfig();
  if (!n.packageName || n.packageName !== cfg.google.packageName) return "ignored";
  return once(`play:${id}`, async () => {
    if (n.subscriptionNotification) {
      await syncPlaySubscription(null, n.subscriptionNotification.purchaseToken);
    } else if (n.oneTimeProductNotification?.notificationType === 1 && n.oneTimeProductNotification.sku === PRODUCT_IDS.credits) {
      // ONE_TIME_PRODUCT_PURCHASED: credit only if we already know the buyer (the app calls /verify too).
      const tokenOwner = await getStore().getBillingLink(`play:${n.oneTimeProductNotification.purchaseToken}`);
      if (tokenOwner) await grantPlayCredits(tokenOwner, n.oneTimeProductNotification.sku, n.oneTimeProductNotification.purchaseToken);
    }
  });
}
