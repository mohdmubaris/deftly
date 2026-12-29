import { listReminders, mergeReminders, remindersRequest } from "@/lib/boards/reminders";
import { requireUser } from "@/lib/server/auth";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { wakeDevices } from "@/lib/server/push";
import { allow } from "@/lib/server/rate-limit";
import { getSettings } from "@/lib/server/settings";
import { getStore } from "@/lib/server/store";

const headers = { "Cache-Control": "private, no-store" };

/** The signed-in person's coming reminders, for all their devices. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const { boards } = await getSettings();
  const on = boards.enabled && boards.reminders;
  return Response.json({ reminders: on ? listReminders(await getStore().getReminders(user.uid), Date.now()) : [] }, { headers });
});

/** Replaces the reminders of some boards. Only the title and time are kept, until they have rung. */
export const PUT = route(async (req) => {
  const user = await requireUser(req);
  if (!allow(`reminders:${user.uid}`, 60, 60_000)) throw new ApiError("rate_limited", "Too many changes at once. Try again in a minute.");
  const { boards } = await getSettings();
  if (!boards.enabled || !boards.reminders) throw new ApiError("tool_disabled", "Reminders are turned off right now.");
  const sent = parseWith(remindersRequest, await readJson(req, 1_000_000)).boards;
  const now = Date.now();
  const kept = await getStore().changeReminders(user.uid, (old) => mergeReminders(old, sent, now));
  await wakeDevices(user.uid).catch(() => undefined); // the apps also check when they open
  return Response.json({ reminders: listReminders(kept, now) }, { headers });
});
