import "server-only";
import { createHash, verify as cryptoVerify, X509Certificate } from "node:crypto";
import { ApiError } from "../http";
import { getStore } from "../store";
import { getBillingConfig, PRODUCT_IDS, planForProduct, type BillingConfig } from "./config";
import { applySubscription, grantCreditPack, once, type SubscriptionState } from "./entitlements";
import { trySaveReceipt, type Payment } from "./receipts";
import { recordRevenue } from "./revenue";

/**
 * App Store (StoreKit 2) signed data verification.
 * Every JWS from Apple carries an x5c chain: leaf → Apple Worldwide Developer Relations intermediate →
 * Apple Root CA - G3. We check the chain signatures, validity dates and Apple's marker OIDs, and pin the
 * root by its SHA-256 fingerprint (the public certificate from https://www.apple.com/certificateauthority/).
 * Override/extend with APPLE_ROOT_CA_SHA256 (comma-separated, hex with or without colons).
 */
export const APPLE_ROOT_CA_G3_SHA256 = "63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179";

const LEAF_OID = Buffer.from("060A2A864886F76364060B01", "hex"); // 1.2.840.113635.100.6.11.1
const INTERMEDIATE_OID = Buffer.from("060A2A864886F76364060201", "hex"); // 1.2.840.113635.100.6.2.1

const normFp = (s: string) => s.replace(/[^0-9a-f]/gi, "").toUpperCase();
export function appleRootFingerprints(): string[] {
  const extra = (process.env.APPLE_ROOT_CA_SHA256 ?? "").split(",").map(normFp).filter(Boolean);
  return extra.length ? extra : [APPLE_ROOT_CA_G3_SHA256];
}

const b64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");

export class AppleJwsError extends Error {}

/** Verifies an App Store JWS and returns its payload. Throws AppleJwsError on any failure. */
export function verifyAppleJws<T extends { signedDate?: number }>(jws: string, opts: { rootFingerprints?: string[]; now?: Date; checkOids?: boolean } = {}): T {
  const parts = jws.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]*$/.test(p))) throw new AppleJwsError("Malformed JWS");
  let header: { alg?: string; x5c?: string[] };
  let payload: T;
  try {
    header = JSON.parse(b64url(parts[0]).toString("utf8"));
    payload = JSON.parse(b64url(parts[1]).toString("utf8"));
  } catch {
    throw new AppleJwsError("Malformed JWS");
  }
  if (header.alg !== "ES256") throw new AppleJwsError("Unexpected algorithm");
  if (!Array.isArray(header.x5c) || header.x5c.length !== 3) throw new AppleJwsError("Missing certificate chain");
  let leaf: X509Certificate, inter: X509Certificate, root: X509Certificate;
  try {
    [leaf, inter, root] = header.x5c.map((c) => new X509Certificate(Buffer.from(c, "base64")));
  } catch {
    throw new AppleJwsError("Bad certificate");
  }
  const pins = (opts.rootFingerprints ?? appleRootFingerprints()).map(normFp);
  if (!pins.includes(normFp(root.fingerprint256))) throw new AppleJwsError("Untrusted root certificate");
  if (!inter.checkIssued(root) || !inter.verify(root.publicKey)) throw new AppleJwsError("Intermediate not signed by the Apple root");
  if (!leaf.checkIssued(inter) || !leaf.verify(inter.publicKey)) throw new AppleJwsError("Leaf not signed by the intermediate");
  if (!inter.ca) throw new AppleJwsError("Intermediate is not a CA");
  if (opts.checkOids !== false) {
    if (!leaf.raw.includes(LEAF_OID)) throw new AppleJwsError("Leaf certificate isn't an App Store signing certificate");
    if (!inter.raw.includes(INTERMEDIATE_OID)) throw new AppleJwsError("Intermediate isn't Apple WWDR");
  }
  // Validity at signing time (Apple's own libraries use signedDate when verifying offline).
  const at = (payload.signedDate ? new Date(payload.signedDate) : (opts.now ?? new Date())).getTime();
  for (const c of [leaf, inter, root]) {
    if (at < Date.parse(c.validFrom) || at > Date.parse(c.validTo)) throw new AppleJwsError("Certificate not valid at signing time");
  }
  const ok = cryptoVerify("sha256", Buffer.from(`${parts[0]}.${parts[1]}`), { key: leaf.publicKey, dsaEncoding: "ieee-p1363" }, b64url(parts[2]));
  if (!ok) throw new AppleJwsError("Bad signature");
  return payload;
}

export interface AppleTransaction {
  transactionId: string;
  originalTransactionId: string;
  bundleId: string;
  productId: string;
  purchaseDate?: number;
  expiresDate?: number;
  revocationDate?: number;
  type?: string;
  appAccountToken?: string;
  environment?: "Sandbox" | "Production" | "Xcode" | "LocalTesting";
  /** Thousandths of the currency unit. */
  price?: number;
  currency?: string;
  signedDate?: number;
}
export interface AppleRenewalInfo {
  autoRenewStatus?: 0 | 1;
  gracePeriodExpiresDate?: number;
  signedDate?: number;
}
interface AppleNotification {
  notificationType: string;
  subtype?: string;
  notificationUUID: string;
  data?: { bundleId?: string; environment?: string; signedTransactionInfo?: string; signedRenewalInfo?: string };
  signedDate?: number;
}

/** Deterministic UUID for StoreKit's appAccountToken (Apple requires a UUID; Firebase uids aren't). */
export function appAccountTokenFor(uid: string): string {
  const h = createHash("sha256").update(`snapdeft-app-account:${uid}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50; // version 5 style
  h[8] = (h[8] & 0x3f) | 0x80; // RFC 4122 variant
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

function checkTransactionClaims(tx: AppleTransaction, cfg: BillingConfig) {
  if (!cfg.apple.bundleId) throw new ApiError("provider_not_configured", "App Store purchases aren't set up yet.");
  if (tx.bundleId !== cfg.apple.bundleId) throw new ApiError("forbidden", "This purchase is for a different app.");
  const env = tx.environment ?? "Production";
  const okEnv = env === cfg.apple.environment || (env === "Sandbox" && cfg.apple.allowSandbox);
  if (!okEnv) throw new ApiError("forbidden", "This purchase was made in a different App Store environment.");
  if (!planForProduct(tx.productId) && tx.productId !== PRODUCT_IDS.credits) throw new ApiError("invalid_request", "Unknown product.");
}

/** Pure: subscription state from a verified transaction (+ optional renewal info). */
export function stateFromAppleTransaction(tx: AppleTransaction, renewal: AppleRenewalInfo | null, now = new Date()): SubscriptionState | null {
  const plan = planForProduct(tx.productId);
  if (!plan) return null;
  const end = tx.expiresDate ? new Date(tx.expiresDate) : null;
  return {
    plan: plan.plan,
    interval: plan.interval,
    source: "appstore",
    active: !tx.revocationDate && (!end || end.getTime() > now.getTime() || Boolean(renewal?.gracePeriodExpiresDate && renewal.gracePeriodExpiresDate > now.getTime())),
    periodEnd: renewal?.gracePeriodExpiresDate && end && renewal.gracePeriodExpiresDate > end.getTime() ? new Date(renewal.gracePeriodExpiresDate) : end,
    productId: tx.productId,
    autoRenew: renewal ? renewal.autoRenewStatus === 1 : true,
    subscriptionId: tx.originalTransactionId,
    environment: tx.environment,
  };
}

export const paymentFromApple = (tx: AppleTransaction): Payment => ({
  source: "appstore",
  transactionId: tx.transactionId,
  periodStart: tx.purchaseDate && tx.expiresDate ? new Date(tx.purchaseDate).toISOString() : null,
  periodEnd: tx.expiresDate ? new Date(tx.expiresDate).toISOString() : null,
  amount: typeof tx.price === "number" ? tx.price / 1000 : null,
  tax: null,
  currency: tx.currency ?? null,
  paidAt: new Date(tx.purchaseDate ?? tx.signedDate ?? Date.now()).toISOString(),
  test: (tx.environment ?? "Production") !== "Production",
});

const decode = <T extends { signedDate?: number }>(jws: string) => {
  try {
    return verifyAppleJws<T>(jws);
  } catch (e) {
    throw new ApiError("forbidden", e instanceof AppleJwsError ? `App Store signature check failed: ${e.message}` : "App Store signature check failed.");
  }
};

/** POST /billing/apple/verify — the app sends Transaction.jwsRepresentation after a purchase or restore. */
export async function verifyApplePurchase(uid: string, signedTransaction: string, signedRenewalInfo?: string) {
  const cfg = await getBillingConfig();
  const tx = decode<AppleTransaction>(signedTransaction);
  checkTransactionClaims(tx, cfg);
  if (tx.appAccountToken && tx.appAccountToken.toLowerCase() !== appAccountTokenFor(uid)) throw new ApiError("forbidden", "This purchase belongs to a different Snapdeft account.");
  const store = getStore();
  const linked = await store.getBillingLink(`appstore:${tx.originalTransactionId}`);
  if (linked && linked !== uid) throw new ApiError("forbidden", "This purchase is already linked to a different Snapdeft account.");
  await store.putBillingLink(`appstore:${tx.originalTransactionId}`, uid);

  if (tx.productId === PRODUCT_IDS.credits) {
    if (tx.revocationDate) return { kind: "credits" as const, granted: false };
    const granted = await grantCreditPack(uid, cfg.creditPack.credits, `appstore:${tx.transactionId}`, "appstore");
    await recordRevenue("appstore", tx.productId, tx.transactionId);
    await trySaveReceipt(uid, tx.productId, paymentFromApple(tx), cfg.creditPack.credits);
    return { kind: "credits" as const, granted };
  }
  const renewal = signedRenewalInfo ? decode<AppleRenewalInfo>(signedRenewalInfo) : null;
  const state = stateFromAppleTransaction(tx, renewal)!;
  const result = await applySubscription(uid, state, cfg.graceDays);
  if (state.active) {
    await recordRevenue("appstore", tx.productId, tx.transactionId);
    await trySaveReceipt(uid, tx.productId, paymentFromApple(tx), 0);
  }
  return { kind: "subscription" as const, result, plan: state.plan, active: state.active, expiresAt: state.periodEnd?.toISOString() ?? null };
}

const ENDS = new Set(["EXPIRED", "GRACE_PERIOD_EXPIRED", "REFUND", "REVOKE"]);

/** POST /billing/apple/notifications — App Store Server Notifications V2. */
export async function handleAppleNotification(signedPayload: string): Promise<"processed" | "duplicate" | "ignored"> {
  const n = decode<AppleNotification>(signedPayload);
  const cfg = await getBillingConfig();
  if (!n.data?.signedTransactionInfo) return "ignored"; // e.g. TEST, CONSUMPTION_REQUEST
  if (cfg.apple.bundleId && n.data.bundleId && n.data.bundleId !== cfg.apple.bundleId) throw new ApiError("forbidden", "Notification for a different app.");
  return once(`appstore:${n.notificationUUID}`, async () => {
    const tx = decode<AppleTransaction>(n.data!.signedTransactionInfo!);
    checkTransactionClaims(tx, cfg);
    const store = getStore();
    const uid =
      (await store.getBillingLink(`appstore:${tx.originalTransactionId}`)) ?? (tx.appAccountToken ? await store.getBillingLink(`aat:${tx.appAccountToken.toLowerCase()}`) : null);
    if (!uid) return; // The app links the purchase with /verify; nothing to update yet.
    await store.putBillingLink(`appstore:${tx.originalTransactionId}`, uid);
    if (tx.productId === PRODUCT_IDS.credits) {
      if (n.notificationType === "ONE_TIME_CHARGE" && !tx.revocationDate) {
        await grantCreditPack(uid, cfg.creditPack.credits, `appstore:${tx.transactionId}`, "appstore");
        await recordRevenue("appstore", tx.productId, tx.transactionId);
        await trySaveReceipt(uid, tx.productId, paymentFromApple(tx), cfg.creditPack.credits);
      }
      return;
    }
    const renewal = n.data!.signedRenewalInfo ? decode<AppleRenewalInfo>(n.data!.signedRenewalInfo) : null;
    const state = stateFromAppleTransaction(tx, renewal)!;
    if (ENDS.has(n.notificationType)) state.active = false;
    if (n.notificationType === "DID_CHANGE_RENEWAL_STATUS") state.autoRenew = n.subtype !== "AUTO_RENEW_DISABLED";
    await applySubscription(uid, state, cfg.graceDays);
    if (n.notificationType === "SUBSCRIBED" || n.notificationType === "DID_RENEW") {
      await recordRevenue("appstore", tx.productId, tx.transactionId);
      await trySaveReceipt(uid, tx.productId, paymentFromApple(tx), 0);
    }
  });
}
