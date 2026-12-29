import { getAuth } from "firebase-admin/auth";
import { adminRoleFor } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { requireUser } from "@/lib/server/auth";
import { devRemoveAccount } from "@/lib/server/dev-accounts";
import { adminApp } from "@/lib/server/firebase-admin";
import { route } from "@/lib/server/http";
import { forgetSharedBoards } from "@/lib/server/live-rules";
import { subscriberId } from "@/lib/server/newsletter";
import { unsubscribeToken } from "@/lib/server/push";
import { creditStatus } from "@/lib/server/quota";
import { getSettings } from "@/lib/server/settings";
import { getStore } from "@/lib/server/store";
import { devDirectory } from "@/lib/server/users";

export const GET = route(async (req) => {
  const user = await requireUser(req);
  const settings = await getSettings();
  const [role, credits] = await Promise.all([adminRoleFor(user), creditStatus(user, settings)]);
  return Response.json({
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    isAdmin: Boolean(role),
    plan: credits.plan,
    credits,
    /** Deprecated (kept for app 1.0): same numbers as `credits`. */
    usage: { aiRequestsToday: credits.used, aiRequestsPerDay: credits.limit },
  });
});

/** Permanently deletes the account and everything the server keeps about it. */
export const DELETE = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true });
  const store = getStore();
  const devices = await store.listDevicesForUser(user.uid);
  await Promise.allSettled(devices.map((d) => unsubscribeToken(d.token, ["all", d.platform])));
  await forgetSharedBoards(user.uid, user.emailVerified ? user.email : null);
  await store.deleteUserData(user.uid);
  // Secu28: only for a confirmed address, or anyone could unsubscribe someone else (CWE-639).
  if (user.email && user.emailVerified) await store.removeSubscriber(subscriberId(user.email.toLowerCase()));
  const app = adminApp();
  if (app) await getAuth(app).deleteUser(user.uid);
  else {
    await devDirectory().remove(user.uid);
    if (user.email) devRemoveAccount(user.email);
  }
  await audit(user.email ?? user.uid, "account.delete", user.uid);
  return Response.json({ ok: true });
});
