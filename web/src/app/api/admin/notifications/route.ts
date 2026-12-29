import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/server/admins";
import { forgetRecentMessages } from "@/lib/server/announcements";
import { audit } from "@/lib/server/audit";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { pushAvailable, sendPush } from "@/lib/server/push";
import { getStore } from "@/lib/server/store";
import { notificationPatchSchema, notificationSchema } from "@/lib/validation";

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
    forgetRecentMessages();
    await audit(user.email, "notification.send", body.audience, { campaignId, status: record.status });
    return Response.json({ ok: true, status: record.status, messageId });
  } catch (e) {
    const error = e instanceof Error ? e.message : "Unknown error";
    await getStore().addNotification({ ...base, status: "failed", error });
    await audit(user.email, "notification.failed", body.audience, { campaignId, error });
    return Response.json({ error: { code: "provider_error", message: `Push failed: ${error}` } }, { status: 502 });
  }
});

/** PATCH: correct a sent message, take it back (`revoked: true`) or show it again (`revoked: false`). */
export const PATCH = route(async (req) => {
  const { user } = await requireAdmin(req);
  const { id, revoked, ...text } = parseWith(notificationPatchSchema, await readJson(req, 10_000));
  const now = new Date().toISOString();
  const edited = Object.values(text).some((v) => v !== undefined);
  const found = await getStore().updateNotification(id, {
    ...text,
    ...(edited ? { editedAt: now } : {}),
    ...(revoked === undefined ? {} : { revokedAt: revoked ? now : null }),
  });
  forgetRecentMessages();
  if (!found) throw new ApiError("not_found", "That message no longer exists.");
  await audit(user.email, revoked === undefined ? "notification.edit" : revoked ? "notification.revoke" : "notification.restore", id);
  return Response.json({ ok: true });
});
