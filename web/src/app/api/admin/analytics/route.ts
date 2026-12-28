import { requireAdmin } from "@/lib/server/admins";
import { rangeQuerySchema } from "@/lib/server/analytics/aggregate";
import { readReport, resolveRange } from "@/lib/server/analytics/collector";
import { parseWith, route } from "@/lib/server/http";
import { getSettings } from "@/lib/server/settings";

/** Aggregated, anonymous usage statistics for the dashboard. */
export const GET = route(async (req) => {
  await requireAdmin(req);
  const q = parseWith(rangeQuerySchema, Object.fromEntries(new URL(req.url).searchParams));
  const [report, settings] = await Promise.all([readReport(resolveRange(q.range, q.from, q.to)), getSettings()]);
  return Response.json({ ...report, currency: settings.plans.currency });
});
