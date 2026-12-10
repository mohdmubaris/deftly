import { z } from "zod";
import { PLAN_IDS } from "@/lib/config-schema";
import { requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { parseWith, readJson, route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

const schema = z.object({
  uid: z.string().min(1).max(128),
  plan: z.enum(PLAN_IDS),
  /** Gift length in months; null = until changed. */
  months: z.union([z.null(), z.number().int().min(1).max(36)]).default(null),
});

/** Admins can give someone Plus/Pro (gifts, testers, support) or move them back to Free. */
export const PUT = route(async (req) => {
  const { user } = await requireAdmin(req);
  const body = parseWith(schema, await readJson(req, 5_000));
  const store = getStore();
  if (body.plan === "free") {
    await store.removePlan(body.uid);
  } else {
    const expires = body.months ? new Date(Date.now() + body.months * 30.44 * 86_400_000).toISOString() : null;
    await store.putPlan({ uid: body.uid, plan: body.plan, source: "admin", expiresAt: expires, updatedAt: new Date().toISOString(), updatedBy: user.email });
  }
  await audit(user.email, "user.plan", body.uid, { plan: body.plan, months: body.months });
  return Response.json({ ok: true });
});
