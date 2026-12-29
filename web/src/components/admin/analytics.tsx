"use client";
import { Download, FileSpreadsheet, Radio, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { Segmented } from "@/components/ui/segmented";
import { downloadBlob } from "@/lib/client/files";
import { TOOLS } from "@/lib/tools";
import { ErrorNote, notifyError, Panel, useAdminApi } from "./shared";

interface Row {
  key: string;
  count: number;
}
interface Point {
  t: string;
  pageviews: number;
  visits: number;
}
interface Report {
  range: { from: string; to: string; grain: "minute" | "hour" | "day" };
  totals: { pageviews: number; visits: number; toolOpens: number; toolUses: number; aiUses: number; signups: number; purchases: number; revenueCents: number };
  series: Point[];
  countries: Row[];
  devices: Row[];
  os: Row[];
  browsers: Row[];
  platforms: Row[];
  pages: Row[];
  tools: { tool: string; opens: number; uses: number }[];
  toolActions: Row[];
  ai: Row[];
  referrers: Row[];
  utm: { source: string; medium: string; campaign: string; count: number }[];
  signups: Row[];
  purchases: Row[];
  revenue: Row[];
  currency: string;
}
interface Live {
  activeNow: number;
  at: string;
  pageviews: number;
  pages: Row[];
  countries: Row[];
}
type RangeId = "60m" | "24h" | "7d" | "30d" | "custom";

const nf = new Intl.NumberFormat();
const regionNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryLabel = (code: string) => {
  if (code === "unknown") return "Unknown";
  let name = code;
  try {
    name = regionNames?.of(code) ?? code;
  } catch {
    /* unknown code */
  }
  return name === code ? code : `${name} (${code})`;
};
const money = (cents: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
  } catch {
    return (cents / 100).toFixed(2);
  }
};
const toolName = (id: string) => TOOLS.find((t) => t.id === id)?.name ?? id;
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

/** Runs `fn` every `ms` while the tab is visible; pauses when hidden and catches up on return. */
function useVisiblePolling(fn: () => void, ms: number, resetKey = "") {
  const saved = useRef(fn);
  useEffect(() => {
    saved.current = fn;
  });
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (id || document.visibilityState === "hidden") return;
      saved.current();
      id = setInterval(() => saved.current(), ms);
    };
    const stop = () => {
      if (id) clearInterval(id);
      id = null;
    };
    const onVis = () => (document.visibilityState === "hidden" ? stop() : start());
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ms, resetKey]);
}

function LivePanel() {
  const call = useAdminApi();
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState<string | null>(null);
  useVisiblePolling(() => {
    call<Live>("/api/admin/analytics/live")
      .then((l) => (setLive(l), setError(null)))
      .catch((e: Error) => setError(e.message));
  }, 5000);
  return (
    <section className="card p-5 sm:p-6" aria-live="polite" data-testid="analytics-live">
      <div className="grid gap-5 md:grid-cols-[220px_1fr_1fr]">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-2">
            <span aria-hidden className="inline-flex h-2.5 w-2.5 rounded-full bg-success" />
            Visitors right now
          </p>
          <p className="mt-2 text-5xl font-semibold tabular-nums tracking-tight text-ink" data-testid="analytics-active-now">
            {live ? nf.format(live.activeNow) : "–"}
          </p>
          <p className="mt-1 text-xs text-ink-3">
            Anonymous sessions in the last 5 minutes · {live ? `${nf.format(live.pageviews)} pageviews` : "loading"} · refreshes every 5 s
          </p>
          <ErrorNote error={error} />
        </div>
        <MiniList title="Pages being viewed" rows={live?.pages ?? []} empty="Nobody on a page right now" />
        <MiniList title="Where they are" rows={(live?.countries ?? []).map((r) => ({ ...r, key: countryLabel(r.key) }))} empty="No visits in the last 5 minutes" />
      </div>
    </section>
  );
}

function MiniList({ title, rows, empty }: { title: string; rows: Row[]; empty: string }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-sm font-semibold text-ink-2">{title}</p>
      {rows.length ? (
        <ul className="space-y-1.5 text-sm">
          {rows.slice(0, 5).map((r) => (
            <li key={r.key} className="flex justify-between gap-3">
              <span className="truncate text-ink">{r.key}</span>
              <span className="tabular-nums text-ink-2">{nf.format(r.count)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-3">{empty}</p>
      )}
    </div>
  );
}

function Tile({ label, value, display }: { label: string; value: number; display?: string }) {
  return (
    <div className="card p-4">
      <p className="text-2xl font-semibold tabular-nums tracking-tight text-ink">{display ?? nf.format(value)}</p>
      <p className="text-sm text-ink-2">{label}</p>
    </div>
  );
}

const fmtTick = (t: string, grain: Report["range"]["grain"]) => {
  const d = new Date(grain === "day" ? `${t}T00:00:00Z` : grain === "hour" ? `${t}:00:00Z` : `${t}:00Z`);
  return grain === "day"
    ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(d)
    : grain === "hour"
      ? new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric" }).format(d)
      : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(d);
};

/** Pageviews (solid line + soft area) and visits (dashed line) on one axis, with a hover crosshair. */
function TimeSeries({ series, grain }: { series: Point[]; grain: Report["range"]["grain"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 220;
  const pad = { l: 40, r: 12, t: 12, b: 26 };
  const max = Math.max(1, ...series.map((p) => Math.max(p.pageviews, p.visits)));
  const nice = (() => {
    const pow = 10 ** Math.floor(Math.log10(max));
    const m = max / pow;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * pow;
  })();
  const x = (i: number) => pad.l + (series.length <= 1 ? 0 : (i / (series.length - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const line = (k: "pageviews" | "visits") => series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const area = series.length ? `${line("pageviews")}L${x(series.length - 1)},${y(0)}L${x(0)},${y(0)}Z` : "";
  const ticks = [0, nice / 2, nice];
  const labelEvery = Math.max(1, Math.ceil(series.length / 6));
  const hp = hover !== null ? series[hover] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (series.length - 1));
    setHover(Math.max(0, Math.min(series.length - 1, i)));
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-ink-2" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded bg-accent" /> Pageviews
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 border-t-2 border-dashed border-ink-2" /> Visits
        </span>
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none select-none"
          role="img"
          aria-label={`Pageviews and visits over time. Peak ${nf.format(max)}.`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)">
                {nf.format(t)}
              </text>
            </g>
          ))}
          {series.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.t} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
                {fmtTick(p.t, grain)}
              </text>
            ) : null,
          )}
          {area && <path d={area} fill="var(--accent)" fillOpacity={0.1} />}
          <path d={line("pageviews")} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <path d={line("visits")} fill="none" stroke="var(--ink-2)" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
          {hp && hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--ink-3)" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(hp.pageviews)} r={4.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
              <circle cx={x(hover)} cy={y(hp.visits)} r={4.5} fill="var(--ink-2)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {hp && hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-[14px] border border-line bg-surface px-3 py-2 text-xs shadow-lg"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > series.length / 2 ? "-105%" : "5%"})` }}
          >
            <p className="font-semibold text-ink">{fmtTick(hp.t, grain)}</p>
            <p className="text-ink-2">Pageviews: <span className="tabular-nums text-ink">{nf.format(hp.pageviews)}</span></p>
            <p className="text-ink-2">Visits: <span className="tabular-nums text-ink">{nf.format(hp.visits)}</span></p>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-ink-3">Show as table</summary>
        <div className="mt-2 max-h-60 overflow-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="text-ink-3">
                <th className="py-1 text-start font-medium">Time (UTC)</th>
                <th className="py-1 text-end font-medium">Visits</th>
                <th className="py-1 text-end font-medium">Pageviews</th>
              </tr>
            </thead>
            <tbody>
              {series.map((p) => (
                <tr key={p.t} className="border-t border-line">
                  <td className="py-1 text-ink-2">{p.t.replace("T", " ")}</td>
                  <td className="py-1 text-end tabular-nums text-ink">{p.visits}</td>
                  <td className="py-1 text-end tabular-nums text-ink">{p.pageviews}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Horizontal bars, one series: label, bar (share of the top row) and value. */
function BarList({ rows, label = (k) => k, empty = "No data yet", unit, format = (n) => nf.format(n) }: { rows: Row[]; label?: (k: string) => string; empty?: string; unit: string; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (!rows.length) return <p className="text-sm text-ink-3">{empty}</p>;
  return (
    <ul className="space-y-1.5">
      {rows.slice(0, 10).map((r) => (
        <li key={r.key} className="group relative" title={`${label(r.key)}: ${format(r.count)} ${unit}`.trim()}>
          <div className="absolute inset-y-0 start-0 rounded-[6px] bg-accent/12 transition-colors group-hover:bg-accent/20" style={{ width: `${(r.count / max) * 100}%` }} />
          <div className="relative flex items-center justify-between gap-3 px-2 py-1.5 text-sm">
            <span className="truncate text-ink">{label(r.key)}</span>
            <span className="shrink-0 tabular-nums text-ink-2">{format(r.count)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Card({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <section className="card p-5">
      <h3 className="font-semibold text-ink">{title}</h3>
      {hint && <p className="text-xs text-ink-3">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function AnalyticsSection() {
  const call = useAdminApi();
  const [range, setRange] = useState<RangeId>("24h");
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(today());
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<null | "csv" | "xlsx">(null);

  const query = useMemo(() => (range === "custom" ? `range=custom&from=${from}&to=${to}` : `range=${range}`), [range, from, to]);
  const load = useCallback(() => {
    setLoading(true);
    call<Report>(`/api/admin/analytics?${query}`)
      .then((r) => (setData(r), setError(null)))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [call, query]);
  // Initial load + refresh: every 60 s for the last hour, every 5 min otherwise (paused while hidden).
  useVisiblePolling(load, range === "60m" ? 60_000 : 300_000, query);

  const exportAs = async (format: "csv" | "xlsx") => {
    setExporting(format);
    try {
      const params = range === "custom" ? `from=${from}&to=${to}` : `range=${range}`;
      const blob = await call<Blob>(`/api/admin/analytics/export?${params}&format=${format}`);
      const stamp = range === "custom" ? `${from}-to-${to}` : `${range}-${today()}`;
      downloadBlob(blob, `snapdeft-analytics-${stamp}.${format}`);
      toast.success(`Exported ${format.toUpperCase()}`);
    } catch (e) {
      notifyError(e);
    } finally {
      setExporting(null);
    }
  };

  const t = data?.totals;
  return (
    <div className="grid gap-4 pb-16" data-testid="admin-analytics">
      <LivePanel />
      <div className="flex flex-wrap items-end gap-3">
        <Segmented<RangeId>
          ariaLabel="Time range"
          value={range}
          onChange={setRange}
          options={[
            { value: "60m", label: "Last 60 min" },
            { value: "24h", label: "24 hours" },
            { value: "7d", label: "7 days" },
            { value: "30d", label: "30 days" },
            { value: "custom", label: "Custom" },
          ]}
        />
        {range === "custom" && (
          <div className="flex items-end gap-2">
            <Field label="From (UTC)" htmlFor="an-from">
              <Input id="an-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-10" />
            </Field>
            <Field label="To (UTC)" htmlFor="an-to">
              <Input id="an-to" type="date" value={to} min={from} max={today()} onChange={(e) => setTo(e.target.value)} className="h-10" />
            </Field>
          </div>
        )}
        <div className="ms-auto flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={load} disabled={loading} aria-label="Refresh">
            {loading ? <LensLoader size={16} /> : <RefreshCw className="h-4 w-4" />}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => exportAs("csv")} disabled={!!exporting} data-testid="analytics-export-csv">
            {exporting === "csv" ? <LensLoader size={16} /> : <Download className="h-4 w-4" />} CSV
          </Button>
          <Button size="sm" variant="secondary" onClick={() => exportAs("xlsx")} disabled={!!exporting} data-testid="analytics-export-xlsx">
            {exporting === "xlsx" ? <LensLoader size={16} /> : <FileSpreadsheet className="h-4 w-4" />} Excel
          </Button>
        </div>
      </div>
      <ErrorNote error={error} />
      {!data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="skeleton h-20 rounded-[18px]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Visits" value={t!.visits} />
            <Tile label="Pageviews" value={t!.pageviews} />
            <Tile label="Tool opens" value={t!.toolOpens} />
            <Tile label="Tool uses" value={t!.toolUses} />
            <Tile label="AI uses" value={t!.aiUses} />
            <Tile label="New sign-ups" value={t!.signups} />
            <Tile label="Purchases" value={t!.purchases} />
            <Tile label="Revenue (estimate)" value={t!.revenueCents} display={money(t!.revenueCents, data.currency)} />
          </div>
          <Panel title="Traffic" description={`Times are UTC, per ${data.range.grain}. A visit is one anonymous browser-tab or app session.`}>
            <TimeSeries series={data.series} grain={data.range.grain} />
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Top countries" hint="Visits, from the CDN's country header — IP addresses are never stored.">
              <BarList rows={data.countries} label={countryLabel} unit="visits" />
            </Card>
            <Card title="Top pages" hint="Pageviews">
              <BarList rows={data.pages} unit="pageviews" />
            </Card>
            <Card title="Most-used tools" hint="Opens vs. finished results (downloads/saves)">
              {data.tools.length ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-ink-3">
                      <th className="pb-1 text-start font-medium">Tool</th>
                      <th className="pb-1 text-end font-medium">Opens</th>
                      <th className="pb-1 text-end font-medium">Uses</th>
                      <th className="pb-1 text-end font-medium">Use rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.tools.map((r) => (
                      <tr key={r.tool} className="border-t border-line">
                        <td className="py-1.5 text-ink">{toolName(r.tool)}</td>
                        <td className="py-1.5 text-end tabular-nums text-ink-2">{nf.format(r.opens)}</td>
                        <td className="py-1.5 text-end tabular-nums text-ink-2">{nf.format(r.uses)}</td>
                        <td className="py-1.5 text-end tabular-nums text-ink-2">{r.opens ? `${Math.round((r.uses / r.opens) * 100)}%` : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-ink-3">No tool activity yet.</p>
              )}
            </Card>
            <Card title="AI features" hint="Successful AI requests">
              <BarList rows={data.ai} unit="uses" />
            </Card>
            <Card title="Referrers" hint="Visits by referring site">
              <BarList rows={data.referrers} unit="visits" />
            </Card>
            <Card title="Campaigns (UTM)" hint="source / medium / campaign">
              <BarList rows={data.utm.map((u) => ({ key: `${u.source} / ${u.medium} / ${u.campaign}`, count: u.count }))} unit="visits" empty="No tagged visits yet. Add ?utm_source=…&utm_campaign=… to your links." />
            </Card>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card title="Platforms">
              <BarList rows={data.platforms} label={(k) => ({ web: "Website", ios: "iPhone/iPad app", android: "Android app" })[k] ?? k} unit="visits" />
            </Card>
            <Card title="Devices">
              <BarList rows={data.devices} label={(k) => k[0].toUpperCase() + k.slice(1)} unit="visits" />
            </Card>
            <Card title="Operating systems">
              <BarList rows={data.os} unit="visits" />
            </Card>
            <Card title="Browsers">
              <BarList rows={data.browsers} unit="visits" />
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="New sign-ups" hint="By method">
              <BarList rows={data.signups} unit="sign-ups" />
            </Card>
            <Card title="Tool actions" hint="What people finish with each tool">
              <BarList rows={data.toolActions} unit="times" />
            </Card>
            <Card title="Purchases" hint="New subscriptions, renewals and credit packs, by product">
              <BarList rows={data.purchases} unit="purchases" empty="No purchases in this range" />
            </Card>
            <Card title="Revenue by channel" hint="Estimated at list price, before tax and store or gateway fees. Payouts are in your Stripe or Paddle, App Store Connect and Play Console reports">
              <BarList
                rows={data.revenue}
                unit=""
                label={(k) => ({ stripe: "Website (Stripe)", paddle: "Website (Paddle)", appstore: "App Store", play: "Google Play" })[k] ?? k}
                format={(n) => money(n, data.currency)}
                empty="No revenue in this range"
              />
            </Card>
          </div>
          <p className="flex items-center gap-2 text-xs text-ink-3">
            <Radio className="h-3.5 w-3.5" /> Cookieless and anonymous: no IP addresses, user ids or emails are stored, and browsers with Global Privacy Control or Do Not Track send nothing.
          </p>
        </>
      )}
    </div>
  );
}
