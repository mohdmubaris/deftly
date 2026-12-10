import { audit } from "@/lib/server/audit";
import { requireUser } from "@/lib/server/auth";
import { ApiError, route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

/** Lists the signed-in user's passkeys (never the keys themselves). */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const keys = await getStore().listPasskeys(user.uid);
  return Response.json({
    passkeys: keys
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((k) => ({ id: k.id, name: k.name, backedUp: k.backedUp, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt })),
  });
});

/** Removes one of the user's passkeys: DELETE /api/v1/passkeys?id=… */
export const DELETE = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const store = getStore();
  const rec = id ? await store.getPasskey(id) : null;
  if (!rec || rec.uid !== user.uid) throw new ApiError("not_found", "Passkey not found.");
  await store.removePasskey(id);
  await audit(user.email ?? user.uid, "passkey.remove", user.uid, { name: rec.name });
  return Response.json({ ok: true });
});
