import { isSuperAdmin, requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { env } from "@/lib/server/env";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { addAdminSchema, emailSchema } from "@/lib/validation";

export const GET = route(async (req) => {
  await requireAdmin(req);
  const added = await getStore().listAdmins();
  const owners = env.superAdmins.map((email) => ({ email, role: "owner" as const, addedBy: "server config", addedAt: null, removable: false }));
  const others = added
    .filter((a) => !isSuperAdmin(a.email))
    .map((a) => ({ email: a.email, role: "admin" as const, addedBy: a.addedBy, addedAt: a.addedAt, removable: true }));
  return Response.json({ admins: [...owners, ...others] });
});

/** Only owners (SUPER_ADMIN_EMAILS) can grant or revoke access. */
export const POST = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  if (role !== "owner") throw new ApiError("forbidden", "Only the owner can add admins.");
  const { email } = parseWith(addAdminSchema, await readJson(req, 10_000));
  if (isSuperAdmin(email)) throw new ApiError("invalid_request", "That email is already an owner.");
  await getStore().putAdmin({ email, role: "admin", addedBy: user.email, addedAt: new Date().toISOString() });
  await audit(user.email, "admin.add", email);
  return Response.json({ ok: true });
});

export const DELETE = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  if (role !== "owner") throw new ApiError("forbidden", "Only the owner can remove admins.");
  const email = parseWith(emailSchema, new URL(req.url).searchParams.get("email") ?? "");
  if (isSuperAdmin(email)) throw new ApiError("invalid_request", "Owners are set in the server configuration and can't be removed here.");
  await getStore().removeAdmin(email);
  await audit(user.email, "admin.remove", email);
  return Response.json({ ok: true });
});
