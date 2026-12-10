import "server-only";
import type { AdminRecord, AuditEntry, DeviceRecord, IntegrationRecord, NotificationRecord, PasskeyRecord, PlanRecord, Store } from "./types";

/** In-process store for local development and tests. Shared across route bundles via globalThis. */
class MemoryStore implements Store {
  readonly kind = "memory" as const;
  settings: unknown | null = null;
  admins = new Map<string, AdminRecord>();
  integrations = new Map<string, IntegrationRecord>();
  usage = new Map<string, number>();
  audit: AuditEntry[] = [];
  devices = new Map<string, DeviceRecord>();
  notifications: NotificationRecord[] = [];
  plans = new Map<string, PlanRecord>();
  passkeys = new Map<string, PasskeyRecord>();
  challenges = new Map<string, { challenge: string; expiresAt: number }>();

  async getSettings() {
    return this.settings ? structuredClone(this.settings) : null;
  }
  async saveSettings(s: unknown) {
    this.settings = structuredClone(s);
  }
  async listAdmins() {
    return [...this.admins.values()].sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  }
  async getAdmin(email: string) {
    return this.admins.get(email.toLowerCase()) ?? null;
  }
  async putAdmin(rec: AdminRecord) {
    this.admins.set(rec.email.toLowerCase(), rec);
  }
  async removeAdmin(email: string) {
    this.admins.delete(email.toLowerCase());
  }
  async listIntegrations() {
    return [...this.integrations.values()].map((r) => structuredClone(r));
  }
  async getIntegration(id: string) {
    const r = this.integrations.get(id);
    return r ? structuredClone(r) : null;
  }
  async putIntegration(rec: IntegrationRecord) {
    this.integrations.set(rec.id, structuredClone(rec));
  }
  async removeIntegration(id: string) {
    this.integrations.delete(id);
  }
  async consumeUsage(uid: string, day: string, limit: number, amount = 1) {
    const k = `${uid}_${day}`;
    const count = this.usage.get(k) ?? 0;
    if (count + amount > limit) return { allowed: false, count };
    this.usage.set(k, count + amount);
    return { allowed: true, count: count + amount };
  }
  async listPasskeys(uid: string) {
    return [...this.passkeys.values()].filter((p) => p.uid === uid).map((p) => structuredClone(p));
  }
  async getPasskey(id: string) {
    const p = this.passkeys.get(id);
    return p ? structuredClone(p) : null;
  }
  async putPasskey(rec: PasskeyRecord) {
    this.passkeys.set(rec.id, structuredClone(rec));
  }
  async removePasskey(id: string) {
    this.passkeys.delete(id);
  }
  async putChallenge(key: string, challenge: string, expiresAt: number) {
    this.challenges.set(key, { challenge, expiresAt });
  }
  async takeChallenge(key: string) {
    const c = this.challenges.get(key);
    this.challenges.delete(key);
    return c && c.expiresAt > Date.now() ? c.challenge : null;
  }
  async getPlan(uid: string) {
    const p = this.plans.get(uid);
    return p ? structuredClone(p) : null;
  }
  async putPlan(rec: PlanRecord) {
    this.plans.set(rec.uid, structuredClone(rec));
  }
  async removePlan(uid: string) {
    this.plans.delete(uid);
    for (const [id, p] of this.passkeys) if (p.uid === uid) this.passkeys.delete(id);
  }
  async countPlans() {
    const out = { plus: 0, pro: 0 };
    for (const p of this.plans.values()) out[p.plan]++;
    return out;
  }
  async getUsage(uid: string, day: string) {
    return this.usage.get(`${uid}_${day}`) ?? 0;
  }
  async totalUsage(day: string) {
    let n = 0;
    for (const [k, v] of this.usage) if (k.endsWith(`_${day}`)) n += v;
    return n;
  }
  async addAudit(entry: AuditEntry) {
    this.audit.unshift({ ...entry, id: `a_${Date.now()}_${this.audit.length}` });
    this.audit.length = Math.min(this.audit.length, 1000);
  }
  async listAudit(limit: number) {
    return this.audit.slice(0, limit);
  }
  async putDevice(d: DeviceRecord) {
    this.devices.set(d.token, d);
  }
  async removeDevice(token: string) {
    this.devices.delete(token);
  }
  async listDevicesForUser(uid: string) {
    return [...this.devices.values()].filter((d) => d.uid === uid);
  }
  async countDevices() {
    return this.devices.size;
  }
  async addNotification(n: NotificationRecord) {
    this.notifications.unshift({ ...n, id: `n_${Date.now()}_${this.notifications.length}` });
  }
  async listNotifications(limit: number) {
    return this.notifications.slice(0, limit);
  }
  async deleteUserData(uid: string) {
    this.plans.delete(uid);
    for (const k of [...this.usage.keys()]) if (k.startsWith(`${uid}_`)) this.usage.delete(k);
    for (const [t, d] of [...this.devices]) if (d.uid === uid) this.devices.delete(t);
  }
}

const g = globalThis as unknown as { __deftlyMemoryStore?: MemoryStore };
export const memoryStore = (): MemoryStore => (g.__deftlyMemoryStore ??= new MemoryStore());
export type { MemoryStore };
