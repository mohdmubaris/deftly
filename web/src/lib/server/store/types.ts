import type { ReceiptRecord } from "@/lib/receipt";
import type { BoardReminders } from "@/lib/boards/reminders";
import type { Sealed } from "../crypto";

export interface AdminRecord {
  email: string;
  role: "owner" | "admin";
  addedBy: string;
  addedAt: string;
}

export interface IntegrationRecord {
  id: string;
  label: string;
  secret: Sealed;
  last4: string;
  enabled: boolean;
  notes?: string;
  custom?: boolean;
  updatedAt: string;
  updatedBy: string;
  lastTest?: { ok: boolean; message: string; at: string };
}

export interface AuditEntry {
  id?: string;
  at: string;
  actor: string;
  action: string;
  target?: string;
  details?: Record<string, unknown>;
}

export interface DeviceRecord {
  token: string;
  uid: string;
  platform: "ios" | "android" | "web";
  locale?: string;
  appVersion?: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id?: string;
  at: string;
  by: string;
  title: string;
  body: string;
  audience: "all" | "ios" | "android";
  deeplink?: string | null;
  messageId?: string | null;
  status: "sent" | "failed" | "simulated";
  error?: string;
  editedAt?: string | null;
  /** Set when an admin takes the message back: it disappears from the website bell. */
  revokedAt?: string | null;
}

export interface PlanRecord {
  uid: string;
  plan: "plus" | "pro";
  /** Who granted it: an admin (gift/test) or a store purchase. */
  source: "admin" | "appstore" | "play" | "stripe" | "paddle";
  /** ISO date; null = no expiry. */
  expiresAt: string | null;
  updatedAt: string;
  updatedBy?: string;
  /** Purchases: product id (e.g. snapdeft.plus.monthly), billing interval and renewal state. */
  productId?: string;
  interval?: "month" | "year";
  autoRenew?: boolean;
  /** Gateway customer (Stripe cus_…, Paddle ctm_…) for the billing portal. */
  customerId?: string;
  /** Stripe/Paddle sub_…, App Store originalTransactionId or Play purchase token. */
  subscriptionId?: string;
  environment?: string;
}

export interface PasskeyRecord {
  /** Credential ID (base64url). */
  id: string;
  uid: string;
  email: string | null;
  /** COSE public key, base64url. */
  publicKey: string;
  counter: number;
  transports: string[];
  /** e.g. "iPhone", "Windows Hello", "Google Password Manager". */
  name: string;
  backedUp: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface SubscriberRecord {
  /** First 32 hex characters of sha256(email). */
  id: string;
  email: string;
  /** Random token for the unsubscribe link. */
  token: string;
  /** Where they signed up, e.g. "footer" or "blog". */
  source: string;
  subscribedAt: string;
}

export interface Store {
  readonly kind: "firestore" | "memory";
  getSettings(): Promise<unknown | null>;
  saveSettings(settings: unknown): Promise<void>;

  listAdmins(): Promise<AdminRecord[]>;
  getAdmin(email: string): Promise<AdminRecord | null>;
  putAdmin(rec: AdminRecord): Promise<void>;
  removeAdmin(email: string): Promise<void>;

  listIntegrations(): Promise<IntegrationRecord[]>;
  getIntegration(id: string): Promise<IntegrationRecord | null>;
  putIntegration(rec: IntegrationRecord): Promise<void>;
  removeIntegration(id: string): Promise<void>;

  /** Atomically increments today's counter if below the limit. */
  /** Atomically adds `amount` to the usage counter for `period` if it stays within `limit`. */
  consumeUsage(uid: string, period: string, limit: number, amount?: number): Promise<{ allowed: boolean; count: number }>;

  listPasskeys(uid: string): Promise<PasskeyRecord[]>;
  getPasskey(id: string): Promise<PasskeyRecord | null>;
  putPasskey(rec: PasskeyRecord): Promise<void>;
  removePasskey(id: string): Promise<void>;
  /** One-time WebAuthn challenges (5-minute expiry). takeChallenge deletes it. */
  putChallenge(key: string, challenge: string, expiresAt: number): Promise<void>;
  takeChallenge(key: string): Promise<string | null>;

  getPlan(uid: string): Promise<PlanRecord | null>;
  putPlan(rec: PlanRecord): Promise<void>;
  removePlan(uid: string): Promise<void>;
  countPlans(): Promise<Record<"plus" | "pro", number>>;
  getUsage(uid: string, day: string): Promise<number>;
  totalUsage(day: string): Promise<number>;

  addAudit(entry: AuditEntry): Promise<void>;
  listAudit(limit: number): Promise<AuditEntry[]>;

  putDevice(d: DeviceRecord): Promise<void>;
  removeDevice(token: string): Promise<void>;
  listDevicesForUser(uid: string): Promise<DeviceRecord[]>;
  countDevices(): Promise<number>;
  /** Coming reminders of one person, by board. */
  getReminders(uid: string): Promise<BoardReminders[]>;
  changeReminders(uid: string, change: (kept: BoardReminders[]) => BoardReminders[]): Promise<BoardReminders[]>;

  addNotification(n: NotificationRecord): Promise<void>;
  listNotifications(limit: number): Promise<NotificationRecord[]>;
  /** Returns false when there is no such message. */
  updateNotification(id: string, patch: Partial<NotificationRecord>): Promise<boolean>;

  /** Removes everything keyed to a user (usage counters, devices), except payment receipts, which accounting law requires. */
  deleteUserData(uid: string): Promise<void>;

  // ───────── Analytics (aggregated counters only, never raw events) ─────────
  /** Applies counter increments to minute/hour/day buckets and records hashed session ids per minute. */
  addAnalytics(delta: AnalyticsDelta): Promise<void>;
  /** Buckets with fromKey <= key <= toKey, sorted by key. */
  readAnalytics(grain: AnalyticsGrain, fromKey: string, toKey: string): Promise<AnalyticsBucket[]>;
  /** Distinct hashed session ids across the given minute keys. */
  countActiveSessions(minuteKeys: string[]): Promise<number>;

  // ───────── Newsletter ─────────
  getSubscriber(id: string): Promise<SubscriberRecord | null>;
  putSubscriber(rec: SubscriberRecord): Promise<void>;
  removeSubscriber(id: string): Promise<void>;
  /** Newest first. */
  listSubscribers(limit: number): Promise<SubscriberRecord[]>;
  countSubscribers(): Promise<number>;

  // ───────── Billing ─────────
  /** Small server-only config docs (config/{id}), e.g. "billing". */
  getConfigDoc(id: string): Promise<unknown | null>;
  putConfigDoc(id: string, data: unknown): Promise<void>;
  /** Idempotency: true the first time a key is claimed, false if already processed. */
  claimEvent(key: string): Promise<boolean>;
  /** Un-claims after a processing failure so the provider's retry is handled. */
  releaseEvent(key: string): Promise<void>;
  /** Maps a gateway/store id (e.g. "stripe:cus_…", "appstore:<originalTransactionId>") to a uid. */
  getBillingLink(key: string): Promise<string | null>;
  putBillingLink(key: string, uid: string): Promise<void>;
  /** Payment receipts. Adding one that already exists changes nothing. */
  addReceipt(rec: ReceiptRecord): Promise<void>;
  /** Newest first. */
  listReceipts(uid: string): Promise<ReceiptRecord[]>;
  /** Purchased credit packs: spent only after plan/free credits run out. Never expire. */
  getBonusCredits(uid: string): Promise<number>;
  addBonusCredits(uid: string, amount: number): Promise<number>;
  consumeBonusCredits(uid: string, amount: number): Promise<{ allowed: boolean; balance: number }>;
}

export type AnalyticsGrain = "minute" | "hour" | "day";
/** Flat counters: "dimension:value" → count (e.g. "t:pv", "country:AE", "page:/tools/qr"). */
export type AnalyticsCounters = Record<string, number>;
export interface AnalyticsBucket {
  key: string;
  counters: AnalyticsCounters;
}
export interface AnalyticsDelta {
  /** expireAt: epoch ms after which the bucket can be deleted (Firestore TTL on `expireAt`). */
  buckets: { grain: AnalyticsGrain; key: string; counters: AnalyticsCounters; expireAt: number }[];
  /** Minute key → hashed (never raw) anonymous session ids seen in that minute. */
  sessions: { key: string; ids: string[]; expireAt: number }[];
}
