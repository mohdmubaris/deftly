import { assertOwner, requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { isBillingSecret, listIntegrationViews, providerById, saveIntegration } from "@/lib/server/integrations";
import { getStore } from "@/lib/server/store";
import { integrationIdSchema, saveIntegrationSchema } from "@/lib/validation";

export const GET = route(async (req) => {
  await requireAdmin(req);
  return Response.json({ integrations: await listIntegrationViews() });
});

/** Create or update. Keys are encrypted (AES-256-GCM) and never returned — only the last 4 characters. */
export const PUT = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  const body = parseWith(saveIntegrationSchema, await readJson(req, 20_000));
  // Payment keys live in the same store, so this route must not be a way around the owner check.
  if (isBillingSecret(body.id)) assertOwner(role);
  const builtIn = providerById(body.id);
  const existing = await getStore().getIntegration(body.id);
  const isCustom = !builtIn;
  if (isCustom && !body.label && !existing) throw new ApiError("invalid_request", "Give the custom integration a name.");
  if (!existing && !body.secret) throw new ApiError("invalid_request", "Paste the API key.");
  await saveIntegration(
    {
      id: body.id,
      label: builtIn?.name ?? body.label ?? existing?.label ?? body.id,
      secret: body.secret,
      enabled: body.enabled,
      notes: body.notes,
      custom: isCustom,
    },
    user.email,
  );
  await audit(user.email, "integration.save", body.id, { keyChanged: Boolean(body.secret), enabled: body.enabled });
  return Response.json({ ok: true });
});

export const DELETE = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  const id = parseWith(integrationIdSchema, new URL(req.url).searchParams.get("id") ?? "");
  if (isBillingSecret(id)) assertOwner(role);
  await getStore().removeIntegration(id);
  await audit(user.email, "integration.delete", id);
  return Response.json({ ok: true });
});
