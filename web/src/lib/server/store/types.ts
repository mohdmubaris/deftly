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
}

export interface PlanRecord {
  uid: string;
  plan: "plus" | "pro";
  /** Who granted it: an admin (gift/test) or a store purchase. */
  source: "admin" | "appstore" | "play" | "stripe";
  /** ISO date; null = no expiry. */
  expiresAt: string | null;
  updatedAt: string;
  updatedBy?: string;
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

  addNotification(n: NotificationRecord): Promise<void>;
  listNotifications(limit: number): Promise<NotificationRecord[]>;

  /** Removes everything keyed to a user (usage counters, devices). */
  deleteUserData(uid: string): Promise<void>;
}
