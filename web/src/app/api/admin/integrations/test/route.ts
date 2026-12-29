import { z } from "zod";
import { assertOwner, requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { getSecret, isBillingSecret, testProvider } from "@/lib/server/integrations";
import { getStore } from "@/lib/server/store";
import { integrationIdSchema } from "@/lib/validation";

export const maxDuration = 30;

export const POST = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  const { id } = parseWith(z.object({ id: integrationIdSchema }), await readJson(req, 5_000));
  if (isBillingSecret(id)) assertOwner(role);
  const key = await getSecret(id);
  if (!key) throw new ApiError("invalid_request", "No enabled key to test.");
  const result = await testProvider(id, key);
  const store = getStore();
  const rec = await store.getIntegration(id);
  if (rec) await store.putIntegration({ ...rec, lastTest: { ...result, at: new Date().toISOString() } });
  await audit(user.email, "integration.test", id, { ok: result.ok });
  return Response.json(result);
});
