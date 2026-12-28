import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { site } from "@/lib/site";
import { csvCell, safe } from "./analytics/export";
import { getStore } from "./store";
import type { SubscriberRecord } from "./store/types";

export const subscriberId = (email: string) => createHash("sha256").update(email).digest("hex").slice(0, 32);

/** Adds an address once. Repeat sign-ups keep the original record, so nothing reveals who is on the list. */
export async function subscribe(email: string, source: string) {
  const store = getStore();
  const id = subscriberId(email);
  if (await store.getSubscriber(id)) return;
  await store.putSubscriber({ id, email, source, token: randomBytes(18).toString("base64url"), subscribedAt: new Date().toISOString() });
}

export async function unsubscribe(id: string, token: string): Promise<boolean> {
  const store = getStore();
  const rec = await store.getSubscriber(id);
  if (!rec) return false;
  const a = Buffer.from(rec.token);
  const b = Buffer.from(token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  await store.removeSubscriber(id);
  return true;
}

export const unsubscribeUrl = (r: SubscriberRecord) => `${site.url}/unsubscribe?id=${r.id}&t=${r.token}`;

const HEAD = ["Email", "Subscribed (UTC)", "Signed up from", "Unsubscribe link"];
const row = (r: SubscriberRecord) => [r.email, r.subscribedAt, r.source, unsubscribeUrl(r)];

export const subscribersToCsv = (list: SubscriberRecord[]) => [HEAD, ...list.map(row)].map((c) => c.map(csvCell).join(",")).join("\r\n") + "\r\n";

export async function subscribersToXlsx(list: SubscriberRecord[]): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = site.name;
  const ws = wb.addWorksheet("Subscribers");
  ws.columns = [34, 26, 18, 80].map((width) => ({ width }));
  ws.addRow(HEAD).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const r of list) ws.addRow(row(r).map(safe));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
