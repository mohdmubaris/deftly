import "server-only";
import type { AnalyticsReport } from "./aggregate";

type Report = AnalyticsReport & { range: { from: string; to: string; grain: string } };

/** Spreadsheet-safe cell: neutralises formula injection (=, +, -, @ at the start). */
export const safe = (v: string | number) => (typeof v === "number" ? v : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
export const csvCell = (v: string | number) => {
  const s = String(safe(v));
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Long format (section, dimension, metric, value) — pivots cleanly in Sheets/Excel. */
export function reportToCsv(r: Report): string {
  const rows: (string | number)[][] = [["section", "dimension", "metric", "value"]];
  rows.push(["range", "from", "iso", r.range.from], ["range", "to", "iso", r.range.to]);
  for (const [k, v] of Object.entries(r.totals)) rows.push(["summary", k, "count", v]);
  for (const p of r.series) rows.push(["timeseries", p.t, "pageviews", p.pageviews], ["timeseries", p.t, "visits", p.visits]);
  const simple: [string, { key: string; count: number }[]][] = [
    ["pages", r.pages], ["countries", r.countries], ["devices", r.devices], ["os", r.os], ["browsers", r.browsers],
    ["platforms", r.platforms], ["referrers", r.referrers], ["ai_features", r.ai], ["tool_actions", r.toolActions], ["signups", r.signups],
  ];
  for (const [section, list] of simple) for (const row of list) rows.push([section, row.key, section === "pages" ? "pageviews" : "count", row.count]);
  for (const t of r.tools) rows.push(["tools", t.tool, "opens", t.opens], ["tools", t.tool, "uses", t.uses]);
  for (const p of r.purchases) rows.push(["purchases", p.key, "count", p.count]);
  for (const v of r.revenue) rows.push(["revenue_estimate", v.key, "amount", (v.count / 100).toFixed(2)]);
  for (const u of r.utm) rows.push(["utm", `${u.source} / ${u.medium} / ${u.campaign}`, "visits", u.count]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export async function reportToXlsx(r: Report): Promise<Buffer> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Snapdeft";
  wb.created = new Date();
  const sheet = (name: string, columns: { header: string; key: string; width?: number }[], rows: object[]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = columns.map((c) => ({ ...c, width: c.width ?? 18 }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const row of rows) ws.addRow(Object.fromEntries(Object.entries(row as Record<string, string | number>).map(([k, v]) => [k, safe(v)])));
    return ws;
  };
  const kv = (list: { key: string; count: number }[]) => list.map((x) => ({ key: x.key, count: x.count }));
  sheet("Summary", [{ header: "Metric", key: "k", width: 28 }, { header: "Value", key: "v", width: 28 }], [
    { k: "From (UTC)", v: r.range.from },
    { k: "To (UTC)", v: r.range.to },
    { k: "Visits", v: r.totals.visits },
    { k: "Pageviews", v: r.totals.pageviews },
    { k: "Tool opens", v: r.totals.toolOpens },
    { k: "Tool uses", v: r.totals.toolUses },
    { k: "AI uses", v: r.totals.aiUses },
    { k: "Sign-ups", v: r.totals.signups },
    { k: "Purchases", v: r.totals.purchases },
    { k: "Revenue, estimated at list price (before tax and fees)", v: r.totals.revenueCents / 100 },
    ...r.referrers.slice(0, 10).map((x) => ({ k: `Referrer: ${x.key}`, v: x.count })),
    ...r.utm.slice(0, 10).map((u) => ({ k: `Campaign: ${u.source} / ${u.medium} / ${u.campaign}`, v: u.count })),
    ...r.ai.map((x) => ({ k: `AI: ${x.key}`, v: x.count })),
    ...r.signups.map((x) => ({ k: `Sign-ups: ${x.key}`, v: x.count })),
  ]);
  sheet("Pages", [{ header: "Page", key: "key", width: 48 }, { header: "Pageviews", key: "count" }], kv(r.pages));
  sheet("Tools", [{ header: "Tool", key: "tool" }, { header: "Opens", key: "opens" }, { header: "Uses", key: "uses" }], r.tools);
  sheet("Countries", [{ header: "Country", key: "key" }, { header: "Visits", key: "count" }], kv(r.countries));
  const dev = [
    ...r.platforms.map((x) => ({ type: "Platform", name: x.key, visits: x.count })),
    ...r.devices.map((x) => ({ type: "Device", name: x.key, visits: x.count })),
    ...r.os.map((x) => ({ type: "OS", name: x.key, visits: x.count })),
    ...r.browsers.map((x) => ({ type: "Browser", name: x.key, visits: x.count })),
  ];
  sheet("Devices", [{ header: "Type", key: "type" }, { header: "Name", key: "name", width: 24 }, { header: "Visits", key: "visits" }], dev);
  sheet("Revenue", [{ header: "Type", key: "type" }, { header: "Name", key: "name", width: 28 }, { header: "Value", key: "value" }], [
    ...r.purchases.map((x) => ({ type: "Purchases", name: x.key, value: x.count })),
    ...r.revenue.map((x) => ({ type: "Estimated revenue", name: x.key, value: x.count / 100 })),
  ]);
  sheet("Timeseries", [{ header: `Time (UTC, per ${r.range.grain})`, key: "t", width: 24 }, { header: "Visits", key: "visits" }, { header: "Pageviews", key: "pageviews" }], r.series);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
