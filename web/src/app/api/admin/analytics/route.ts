import { requireAdmin } from "@/lib/server/admins";
import { rangeQuerySchema } from "@/lib/server/analytics/aggregate";
import { readReport, resolveRange } from "@/lib/server/analytics/collector";
import { parseWith, route } from "@/lib/server/http";

/** Aggregated, anonymous usage statistics for the dashboard. */
export const GET = route(async (req) => {
  await requireAdmin(req);
  const q = parseWith(rangeQuerySchema, Object.fromEntries(new URL(req.url).searchParams));
  return Response.json(await readReport(resolveRange(q.range, q.from, q.to)));
});
