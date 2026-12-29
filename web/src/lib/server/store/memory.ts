import "server-only";
import type { BoardReminders } from "@/lib/boards/reminders";
import type { ReceiptRecord } from "@/lib/receipt";
import type { AdminRecord, AuditEntry, DeviceRecord, IntegrationRecord, NotificationRecord, PasskeyRecord, PlanRecord, SubscriberRecord, Store } from "./types";
import type { AnalyticsBucket, AnalyticsCounters, AnalyticsDelta, AnalyticsGrain } from "./types";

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
  reminders = new Map<string, BoardReminders[]>();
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
  async getReminders(uid: string) {
    return this.reminders.get(uid) ?? [];
  }
  async changeReminders(uid: string, change: (kept: BoardReminders[]) => BoardReminders[]) {
    const next = change(this.reminders.get(uid) ?? []);
    this.reminders.set(uid, next);
    return next;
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
  async updateNotification(id: string, patch: Partial<NotificationRecord>) {
    const n = this.notifications.find((x) => x.id === id);
    if (!n) return false;
    Object.assign(n, patch);
    return true;
  }
  async deleteUserData(uid: string) {
    this.plans.delete(uid);
    for (const k of [...this.usage.keys()]) if (k.startsWith(`${uid}_`)) this.usage.delete(k);
    for (const [t, d] of [...this.devices]) if (d.uid === uid) this.devices.delete(t);
    this.bonusCredits.delete(uid);
    this.reminders.delete(uid);
  }

  // ───────── Analytics ─────────
  analytics = new Map<string, { counters: AnalyticsCounters; expireAt: number }>(); // `${grain}|${key}`
  activeSessions = new Map<string, { ids: Set<string>; expireAt: number }>();
  async addAnalytics(delta: AnalyticsDelta) {
    const now = Date.now();
    for (const b of delta.buckets) {
      const id = `${b.grain}|${b.key}`;
      const cur = this.analytics.get(id) ?? { counters: {}, expireAt: b.expireAt };
      for (const [k, v] of Object.entries(b.counters)) cur.counters[k] = (cur.counters[k] ?? 0) + v;
      cur.expireAt = Math.max(cur.expireAt, b.expireAt);
      this.analytics.set(id, cur);
    }
    for (const s of delta.sessions) {
      const cur = this.activeSessions.get(s.key) ?? { ids: new Set<string>(), expireAt: s.expireAt };
      s.ids.forEach((i) => cur.ids.add(i));
      this.activeSessions.set(s.key, cur);
    }
    for (const [k, v] of this.analytics) if (v.expireAt < now) this.analytics.delete(k);
    for (const [k, v] of this.activeSessions) if (v.expireAt < now) this.activeSessions.delete(k);
  }
  async readAnalytics(grain: AnalyticsGrain, fromKey: string, toKey: string) {
    const out: AnalyticsBucket[] = [];
    for (const [id, v] of this.analytics) {
      const [g, key] = [id.slice(0, id.indexOf("|")), id.slice(id.indexOf("|") + 1)];
      if (g === grain && key >= fromKey && key <= toKey) out.push({ key, counters: { ...v.counters } });
    }
    return out.sort((a, b) => a.key.localeCompare(b.key));
  }
  async countActiveSessions(minuteKeys: string[]) {
    const all = new Set<string>();
    for (const k of minuteKeys) this.activeSessions.get(k)?.ids.forEach((i) => all.add(i));
    return all.size;
  }

  // ───────── Newsletter ─────────
  subscribers = new Map<string, SubscriberRecord>();
  async getSubscriber(id: string) {
    return this.subscribers.get(id) ?? null;
  }
  async putSubscriber(rec: SubscriberRecord) {
    this.subscribers.set(rec.id, { ...rec });
  }
  async removeSubscriber(id: string) {
    this.subscribers.delete(id);
  }
  async listSubscribers(limit: number) {
    return [...this.subscribers.values()].sort((a, b) => b.subscribedAt.localeCompare(a.subscribedAt)).slice(0, limit);
  }
  async countSubscribers() {
    return this.subscribers.size;
  }

  // ───────── Billing ─────────
  configDocs = new Map<string, unknown>();
  processedEvents = new Set<string>();
  billingLinks = new Map<string, string>();
  bonusCredits = new Map<string, number>();
  async getConfigDoc(id: string) {
    const v = this.configDocs.get(id);
    return v === undefined ? null : structuredClone(v);
  }
  async putConfigDoc(id: string, data: unknown) {
    this.configDocs.set(id, structuredClone(data));
  }
  async claimEvent(key: string) {
    if (this.processedEvents.has(key)) return false;
    this.processedEvents.add(key);
    return true;
  }
  async releaseEvent(key: string) {
    this.processedEvents.delete(key);
  }
  async getBillingLink(key: string) {
    return this.billingLinks.get(key) ?? null;
  }
  async putBillingLink(key: string, uid: string) {
    this.billingLinks.set(key, uid);
  }
  receipts = new Map<string, ReceiptRecord>();
  async addReceipt(rec: ReceiptRecord) {
    if (!this.receipts.has(rec.id)) this.receipts.set(rec.id, structuredClone(rec));
  }
  async listReceipts(uid: string) {
    return [...this.receipts.values()].filter((r) => r.uid === uid).sort((a, b) => b.paidAt.localeCompare(a.paidAt)).map((r) => structuredClone(r));
  }
  async getBonusCredits(uid: string) {
    return this.bonusCredits.get(uid) ?? 0;
  }
  async addBonusCredits(uid: string, amount: number) {
    const n = (this.bonusCredits.get(uid) ?? 0) + amount;
    this.bonusCredits.set(uid, n);
    return n;
  }
  async consumeBonusCredits(uid: string, amount: number) {
    const balance = this.bonusCredits.get(uid) ?? 0;
    if (balance < amount) return { allowed: false, balance };
    this.bonusCredits.set(uid, balance - amount);
    return { allowed: true, balance: balance - amount };
  }
}

const g = globalThis as unknown as { __snapdeftMemoryStore?: MemoryStore };
export const memoryStore = (): MemoryStore => (g.__snapdeftMemoryStore ??= new MemoryStore());
export type { MemoryStore };
