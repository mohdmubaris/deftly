import { requireUser } from "@/lib/server/auth";
import { parseWith, readJson, route } from "@/lib/server/http";
import { subscribeToken, unsubscribeToken } from "@/lib/server/push";
import { getStore } from "@/lib/server/store";
import { deviceDeleteSchema, deviceSchema } from "@/lib/validation";

export const POST = route(async (req) => {
  const user = await requireUser(req);
  const body = parseWith(deviceSchema, await readJson(req, 20_000));
  const topics = ["all", body.platform];
  await getStore().putDevice({ ...body, uid: user.uid, updatedAt: new Date().toISOString() });
  await subscribeToken(body.token, topics).catch((e) => console.error("[snapdeft] topic subscribe failed", e));
  return Response.json({ ok: true, topics });
});

export const DELETE = route(async (req) => {
  const user = await requireUser(req);
  const { token } = parseWith(deviceDeleteSchema, await readJson(req, 20_000));
  // Secu28: only the account that registered a device can remove it (IDOR, CWE-639).
  if (!(await getStore().listDevicesForUser(user.uid)).some((d) => d.token === token)) return Response.json({ ok: true });
  await getStore().removeDevice(token);
  await unsubscribeToken(token, ["all", "ios", "android", "web"]).catch(() => undefined);
  return Response.json({ ok: true });
});
