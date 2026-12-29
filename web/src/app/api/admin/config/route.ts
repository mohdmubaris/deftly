import { isDeepStrictEqual } from "node:util";
import { assertOwner, requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { parseWith, readJson, route } from "@/lib/server/http";
import { freePoolUsed } from "@/lib/server/quota";
import { applySharingRules } from "@/lib/server/live-rules";
import { computeFeatures, getSettings, saveSettings } from "@/lib/server/settings";
import { settingsUpdateSchema } from "@/lib/validation";

export const GET = route(async (req) => {
  await requireAdmin(req);
  const settings = await getSettings();
  const [effectiveFeatures, poolUsed] = await Promise.all([computeFeatures(settings), freePoolUsed()]);
  return Response.json({ settings, effectiveFeatures, freePoolUsed: poolUsed });
});

export const PUT = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  const before = await getSettings();
  const next = parseWith(settingsUpdateSchema, await readJson(req, 50_000));
  if (!isDeepStrictEqual(next.plans, before.plans)) assertOwner(role); // prices and "Sell plans"
  const sharing = (s: typeof next) => [s.boards.enabled, s.boards.sharing, s.boards.publicLink].join();
  if (sharing(next) !== sharing(before)) await applySharingRules(next.boards);
  await saveSettings(next);
  const changed = Object.keys(next).filter((k) => JSON.stringify(next[k as keyof typeof next]) !== JSON.stringify(before[k as keyof typeof before]));
  await audit(user.email, "config.update", "settings", { changed });
  return Response.json({ ok: true, settings: next, effectiveFeatures: await computeFeatures(next) });
});
