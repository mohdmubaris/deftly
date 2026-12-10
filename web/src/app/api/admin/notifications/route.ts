import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { parseWith, readJson, route } from "@/lib/server/http";
import { pushAvailable, sendPush } from "@/lib/server/push";
import { getStore } from "@/lib/server/store";
import { notificationSchema } from "@/lib/validation";

export const GET = route(async (req) => {
  await requireAdmin(req);
  return Response.json({ notifications: await getStore().listNotifications(50), delivery: pushAvailable() ? "fcm" : "simulated" });
});

export const POST = route(async (req) => {
  const { user } = await requireAdmin(req);
  const body = parseWith(notificationSchema, await readJson(req, 10_000));
  const campaignId = `c_${randomUUID().slice(0, 8)}`;
  const base = { at: new Date().toISOString(), by: user.email, title: body.title, body: body.body, audience: body.audience, deeplink: body.deeplink ?? null };
  try {
    const messageId = await sendPush({ ...body, campaignId });
    const record = { ...base, messageId, status: messageId ? ("sent" as const) : ("simulated" as const) };
    await getStore().addNotification(record);
    await audit(user.email, "notification.send", body.audience, { campaignId, status: record.status });
    return Response.json({ ok: true, status: record.status, messageId });
  } catch (e) {
    const error = e instanceof Error ? e.message : "Unknown error";
    await getStore().addNotification({ ...base, status: "failed", error });
    await audit(user.email, "notification.failed", body.audience, { campaignId, error });
    return Response.json({ error: { code: "provider_error", message: `Push failed: ${error}` } }, { status: 502 });
  }
});
