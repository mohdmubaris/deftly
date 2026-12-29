import { requireAdmin } from "@/lib/server/admins";
import { rangeQuerySchema } from "@/lib/server/analytics/aggregate";
import { readReport, resolveRange } from "@/lib/server/analytics/collector";
import { reportToCsv, reportToXlsx } from "@/lib/server/analytics/export";
import { audit } from "@/lib/server/audit";
import { parseWith, route } from "@/lib/server/http";

/** Admin-only, audited export: GET ?from=YYYY-MM-DD&to=YYYY-MM-DD&format=csv|xlsx (or ?range=7d). */
export const GET = route(async (req) => {
  const { user } = await requireAdmin(req);
  const params = Object.fromEntries(new URL(req.url).searchParams);
  if (params.from && params.to && !params.range) params.range = "custom";
  const q = parseWith(rangeQuerySchema, params);
  const format = q.format ?? "csv";
  const report = await readReport(resolveRange(q.range, q.from, q.to), 1000);
  await audit(user.email, "analytics.export", format, { range: q.range, from: report.range.from, to: report.range.to });
  const name = `snapdeft-analytics-${report.range.from.slice(0, 10)}-to-${report.range.to.slice(0, 10)}`;
  if (format === "xlsx") {
    const buf = await reportToXlsx(report);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}.xlsx"`,
      },
    });
  }
  return new Response(reportToCsv(report), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
});
