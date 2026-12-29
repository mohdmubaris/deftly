import "server-only";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import type { BoardReminders } from "@/lib/boards/reminders";
import type { ReceiptRecord } from "@/lib/receipt";
import type { AdminRecord, AuditEntry, DeviceRecord, IntegrationRecord, NotificationRecord, Store, PlanRecord, SubscriberRecord, PasskeyRecord } from "./types";
import { Timestamp } from "firebase-admin/firestore";
import type { AnalyticsCounters, AnalyticsDelta, AnalyticsGrain } from "./types";

/**
 * Collections (all server-only; firestore.rules denies every client read/write):
 *   config/settings, admins/{email}, integrations/{id}, usage/{uid}_{day},
 *   audit/{auto}, devices/{token}, notifications/{auto}
 */
export class FirestoreStore implements Store {
  readonly kind = "firestore" as const;
  constructor(private db: Firestore) {}

  async getSettings() {
    const s = await this.db.doc("config/settings").get();
    return s.exists ? s.data() ?? null : null;
  }
  async saveSettings(settings: unknown) {
    await this.db.doc("config/settings").set(settings as Record<string, unknown>);
  }
  async listAdmins() {
    const q = await this.db.collection("admins").orderBy("addedAt").get();
    return q.docs.map((d) => d.data() as AdminRecord);
  }
  async getAdmin(email: string) {
    const d = await this.db.doc(`admins/${email.toLowerCase()}`).get();
    return d.exists ? (d.data() as AdminRecord) : null;
  }
  async putAdmin(rec: AdminRecord) {
    await this.db.doc(`admins/${rec.email.toLowerCase()}`).set(rec);
  }
  async removeAdmin(email: string) {
    await this.db.doc(`admins/${email.toLowerCase()}`).delete();
  }
  async listIntegrations() {
    const q = await this.db.collection("integrations").get();
    return q.docs.map((d) => d.data() as IntegrationRecord);
  }
  async getIntegration(id: string) {
    const d = await this.db.doc(`integrations/${id}`).get();
    return d.exists ? (d.data() as IntegrationRecord) : null;
  }
  async putIntegration(rec: IntegrationRecord) {
    await this.db.doc(`integrations/${rec.id}`).set(JSON.parse(JSON.stringify(rec)));
  }
  async removeIntegration(id: string) {
    await this.db.doc(`integrations/${id}`).delete();
  }
  async consumeUsage(uid: string, day: string, limit: number, amount = 1) {
    const ref = this.db.doc(`usage/${uid}_${day}`);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const count = (snap.exists ? (snap.get("count") as number) : 0) ?? 0;
      if (count + amount > limit) return { allowed: false, count };
      tx.set(ref, { uid, day, count: FieldValue.increment(amount), updatedAt: new Date().toISOString() }, { merge: true });
      return { allowed: true, count: count + amount };
    });
  }
  async getUsage(uid: string, day: string) {
    const d = await this.db.doc(`usage/${uid}_${day}`).get();
    return d.exists ? ((d.get("count") as number) ?? 0) : 0;
  }
  async totalUsage(day: string) {
    const agg = await this.db.collection("usage").where("day", "==", day).aggregate({ total: AggregateSum("count") }).get();
    return (agg.data().total as number | null) ?? 0;
  }
  async addAudit(entry: AuditEntry) {
    await this.db.collection("audit").add(JSON.parse(JSON.stringify(entry)));
  }
  async listAudit(limit: number) {
    const q = await this.db.collection("audit").orderBy("at", "desc").limit(limit).get();
    return q.docs.map((d) => ({ id: d.id, ...(d.data() as AuditEntry) }));
  }
  async putDevice(d: DeviceRecord) {
    await this.db.doc(`devices/${encodeURIComponent(d.token)}`).set(JSON.parse(JSON.stringify(d)));
  }
  async removeDevice(token: string) {
    await this.db.doc(`devices/${encodeURIComponent(token)}`).delete();
  }
  async listDevicesForUser(uid: string) {
    const q = await this.db.collection("devices").where("uid", "==", uid).get();
    return q.docs.map((d) => d.data() as DeviceRecord);
  }
  async getReminders(uid: string) {
    return ((await this.db.doc(`reminders/${uid}`).get()).get("boards") as BoardReminders[] | undefined) ?? [];
  }
  async changeReminders(uid: string, change: (kept: BoardReminders[]) => BoardReminders[]) {
    const ref = this.db.doc(`reminders/${uid}`);
    return this.db.runTransaction(async (tx) => {
      const next = change(((await tx.get(ref)).get("boards") as BoardReminders[] | undefined) ?? []);
      if (next.length) tx.set(ref, { boards: next });
      else tx.delete(ref);
      return next;
    });
  }
  async countDevices() {
    const agg = await this.db.collection("devices").count().get();
    return agg.data().count;
  }
  async addNotification(n: NotificationRecord) {
    await this.db.collection("notifications").add(JSON.parse(JSON.stringify(n)));
  }
  async listNotifications(limit: number) {
    const q = await this.db.collection("notifications").orderBy("at", "desc").limit(limit).get();
    return q.docs.map((d) => ({ id: d.id, ...(d.data() as NotificationRecord) }));
  }
  async updateNotification(id: string, patch: Partial<NotificationRecord>) {
    const ref = this.db.doc(`notifications/${id}`);
    if (!(await ref.get()).exists) return false;
    await ref.update(JSON.parse(JSON.stringify(patch)));
    return true;
  }
  async listPasskeys(uid: string) {
    const q = await this.db.collection("passkeys").where("uid", "==", uid).get();
    return q.docs.map((d) => d.data() as PasskeyRecord);
  }
  async getPasskey(id: string) {
    const d = await this.db.doc(`passkeys/${id}`).get();
    return d.exists ? (d.data() as PasskeyRecord) : null;
  }
  async putPasskey(rec: PasskeyRecord) {
    await this.db.doc(`passkeys/${rec.id}`).set(JSON.parse(JSON.stringify(rec)));
  }
  async removePasskey(id: string) {
    await this.db.doc(`passkeys/${id}`).delete();
  }
  async putChallenge(key: string, challenge: string, expiresAt: number) {
    await this.db.doc(`webauthnChallenges/${encodeURIComponent(key)}`).set({ challenge, expiresAt });
  }
  async takeChallenge(key: string) {
    const ref = this.db.doc(`webauthnChallenges/${encodeURIComponent(key)}`);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      tx.delete(ref);
      const { challenge, expiresAt } = snap.data() as { challenge: string; expiresAt: number };
      return expiresAt > Date.now() ? challenge : null;
    });
  }
  async getPlan(uid: string) {
    const d = await this.db.doc(`plans/${uid}`).get();
    return d.exists ? (d.data() as PlanRecord) : null;
  }
  async putPlan(rec: PlanRecord) {
    await this.db.doc(`plans/${rec.uid}`).set(JSON.parse(JSON.stringify(rec)));
  }
  async removePlan(uid: string) {
    await this.db.doc(`plans/${uid}`).delete();
  }
  async countPlans() {
    const [plus, pro] = await Promise.all(["plus", "pro"].map((p) => this.db.collection("plans").where("plan", "==", p).count().get()));
    return { plus: plus.data().count, pro: pro.data().count };
  }
  async deleteUserData(uid: string) {
    const batch = this.db.batch();
    batch.delete(this.db.doc(`plans/${uid}`));
    const passkeys = await this.db.collection("passkeys").where("uid", "==", uid).get();
    passkeys.docs.forEach((d) => batch.delete(d.ref));
    const usage = await this.db.collection("usage").where("uid", "==", uid).get();
    usage.docs.forEach((d) => batch.delete(d.ref));
    const devices = await this.db.collection("devices").where("uid", "==", uid).get();
    devices.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(this.db.doc(`credits/${uid}`));
    batch.delete(this.db.doc(`reminders/${uid}`));
    await batch.commit();
  }

  // ───────── Analytics: analyticsMinute|Hour|Day/{key} { key, expireAt, c: { counter: n } }, analyticsActive/{minute} { ids[] } ─────────
  // Configure a Firestore TTL policy on `expireAt` for these collections and billingEvents.
  async addAnalytics(delta: AnalyticsDelta) {
    const ops: [string, Record<string, unknown>][] = [];
    for (const b of delta.buckets) {
      const c: Record<string, FieldValue> = {};
      for (const [k, v] of Object.entries(b.counters)) c[encodeCounterKey(k)] = FieldValue.increment(v);
      ops.push([`${ANALYTICS_COL[b.grain]}/${b.key}`, { key: b.key, expireAt: Timestamp.fromMillis(b.expireAt), c }]);
    }
    for (const s of delta.sessions) {
      if (s.ids.length) ops.push([`analyticsActive/${s.key}`, { key: s.key, expireAt: Timestamp.fromMillis(s.expireAt), ids: FieldValue.arrayUnion(...s.ids) }]);
    }
    for (let i = 0; i < ops.length; i += 400) {
      const batch = this.db.batch();
      for (const [path, data] of ops.slice(i, i + 400)) batch.set(this.db.doc(path), data, { merge: true });
      await batch.commit();
    }
  }
  async readAnalytics(grain: AnalyticsGrain, fromKey: string, toKey: string) {
    const q = await this.db.collection(ANALYTICS_COL[grain]).where("key", ">=", fromKey).where("key", "<=", toKey).orderBy("key").get();
    return q.docs.map((d) => {
      const raw = (d.get("c") as Record<string, number> | undefined) ?? {};
      const counters: AnalyticsCounters = {};
      for (const [k, v] of Object.entries(raw)) counters[decodeCounterKey(k)] = v;
      return { key: d.get("key") as string, counters };
    });
  }
  async countActiveSessions(minuteKeys: string[]) {
    if (!minuteKeys.length) return 0;
    const snaps = await this.db.getAll(...minuteKeys.map((k) => this.db.doc(`analyticsActive/${k}`)));
    const all = new Set<string>();
    for (const s of snaps) for (const id of (s.exists ? (s.get("ids") as string[]) : null) ?? []) all.add(id);
    return all.size;
  }

  // ───────── Billing: config/{id}, billingEvents/{key}, billingLinks/{key}, credits/{uid}, receipts/{id} ─────────
  async getConfigDoc(id: string) {
    const d = await this.db.doc(`config/${id}`).get();
    return d.exists ? (d.data() ?? null) : null;
  }
  async putConfigDoc(id: string, data: unknown) {
    await this.db.doc(`config/${id}`).set(JSON.parse(JSON.stringify(data)));
  }
  async claimEvent(key: string) {
    try {
      await this.db.doc(`billingEvents/${encodeURIComponent(key)}`).create({ at: new Date().toISOString(), expireAt: Timestamp.fromMillis(Date.now() + 120 * 86_400_000) });
      return true;
    } catch (e) {
      if ((e as { code?: number }).code === 6) return false; // ALREADY_EXISTS
      throw e;
    }
  }
  async releaseEvent(key: string) {
    await this.db.doc(`billingEvents/${encodeURIComponent(key)}`).delete();
  }
  async getSubscriber(id: string) {
    const d = await this.db.doc(`subscribers/${id}`).get();
    return d.exists ? (d.data() as SubscriberRecord) : null;
  }
  async putSubscriber(rec: SubscriberRecord) {
    await this.db.doc(`subscribers/${rec.id}`).set({ ...rec });
  }
  async removeSubscriber(id: string) {
    await this.db.doc(`subscribers/${id}`).delete();
  }
  async listSubscribers(limit: number) {
    const q = await this.db.collection("subscribers").orderBy("subscribedAt", "desc").limit(limit).get();
    return q.docs.map((d) => d.data() as SubscriberRecord);
  }
  async countSubscribers() {
    return (await this.db.collection("subscribers").count().get()).data().count;
  }
  async getBillingLink(key: string) {
    const d = await this.db.doc(`billingLinks/${encodeURIComponent(key)}`).get();
    return d.exists ? ((d.get("uid") as string) ?? null) : null;
  }
  async putBillingLink(key: string, uid: string) {
    await this.db.doc(`billingLinks/${encodeURIComponent(key)}`).set({ uid, updatedAt: new Date().toISOString() });
  }
  async addReceipt(rec: ReceiptRecord) {
    await this.db.doc(`receipts/${rec.id}`).create(JSON.parse(JSON.stringify(rec))).catch((e: { code?: number }) => {
      if (e.code !== 6) throw e; // 6 = ALREADY_EXISTS: keep the first one
    });
  }
  async listReceipts(uid: string) {
    // Sorted here rather than in the query, which would need a composite index.
    const q = await this.db.collection("receipts").where("uid", "==", uid).get();
    return q.docs.map((d) => d.data() as ReceiptRecord).sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }
  async getBonusCredits(uid: string) {
    const d = await this.db.doc(`credits/${uid}`).get();
    return d.exists ? ((d.get("balance") as number) ?? 0) : 0;
  }
  async addBonusCredits(uid: string, amount: number) {
    const ref = this.db.doc(`credits/${uid}`);
    await ref.set({ uid, balance: FieldValue.increment(amount), updatedAt: new Date().toISOString() }, { merge: true });
    return ((await ref.get()).get("balance") as number) ?? amount;
  }
  async consumeBonusCredits(uid: string, amount: number) {
    const ref = this.db.doc(`credits/${uid}`);
    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const balance = (snap.exists ? (snap.get("balance") as number) : 0) ?? 0;
      if (balance < amount) return { allowed: false, balance };
      tx.set(ref, { uid, balance: FieldValue.increment(-amount), updatedAt: new Date().toISOString() }, { merge: true });
      return { allowed: true, balance: balance - amount };
    });
  }
}

const ANALYTICS_COL: Record<AnalyticsGrain, string> = { minute: "analyticsMinute", hour: "analyticsHour", day: "analyticsDay" };
/** Map keys hold page paths etc.; escape anything outside a safe set so they are always plain field names. */
const encodeCounterKey = (k: string) => encodeURIComponent(k).replace(/[.!~*'()]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
const decodeCounterKey = (k: string) => {
  try {
    return decodeURIComponent(k);
  } catch {
    return k;
  }
};

import { AggregateField } from "firebase-admin/firestore";
const AggregateSum = (field: string) => AggregateField.sum(field);
