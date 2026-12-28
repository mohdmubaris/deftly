import { isSuperAdmin, requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { env } from "@/lib/server/env";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";
import { userDirectory } from "@/lib/server/users";
import { userActionSchema } from "@/lib/validation";

export const GET = route(async (req) => {
  await requireAdmin(req);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const dir = userDirectory();
  const store = getStore();
  const withPlans = <T extends { uid: string }>(list: T[]) =>
    Promise.all(list.map(async (u) => ({ ...u, plan: (await store.getPlan(u.uid).catch(() => null)) ?? null })));
  if (q.includes("@")) {
    const u = await dir.findByEmail(q);
    return Response.json({ users: await withPlans(u ? [u] : []), nextPageToken: null });
  }
  const page = await dir.list(url.searchParams.get("pageToken") ?? undefined, 50);
  const users = q ? page.users.filter((u) => `${u.email ?? ""} ${u.displayName ?? ""} ${u.uid}`.toLowerCase().includes(q)) : page.users;
  return Response.json({ users: await withPlans(users), nextPageToken: page.nextPageToken });
});

/** Secu28: an admin added from the dashboard must not be able to lock out or delete an owner (CWE-269). */
async function assertNotOwner(uid: string) {
  const targets = await Promise.all(env.superAdmins.map((email) => userDirectory().findByEmail(email).catch(() => null)));
  if (targets.some((t) => t?.uid === uid && isSuperAdmin(t.email))) throw new ApiError("forbidden", "Owner accounts can't be disabled or deleted here.");
}

export const PATCH = route(async (req) => {
  const { user } = await requireAdmin(req);
  const body = parseWith(userActionSchema, await readJson(req, 10_000));
  if (body.uid === user.uid) throw new ApiError("invalid_request", "You can't disable your own account.");
  await assertNotOwner(body.uid);
  await userDirectory().setDisabled(body.uid, body.disabled);
  await audit(user.email, body.disabled ? "user.disable" : "user.enable", body.uid);
  return Response.json({ ok: true });
});

export const DELETE = route(async (req) => {
  const { user } = await requireAdmin(req);
  const uid = new URL(req.url).searchParams.get("uid") ?? "";
  if (!uid) throw new ApiError("invalid_request", "uid is required.");
  if (uid === user.uid) throw new ApiError("invalid_request", "Delete your own account from the Account page instead.");
  await assertNotOwner(uid);
  await getStore().deleteUserData(uid);
  await userDirectory().remove(uid);
  await audit(user.email, "user.delete", uid);
  return Response.json({ ok: true });
});
