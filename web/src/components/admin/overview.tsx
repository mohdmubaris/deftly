"use client";
import { Bell, Blocks, Cpu, ShieldCheck, Sparkles, TriangleAlert, Users, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { ErrorNote, useAdminResource, type AdminMe } from "./shared";

interface Stats {
  users: { count: number; capped: boolean };
  aiRequestsToday: number;
  devices: number;
  integrations: { configured: string[]; total: number };
  toolsEnabled: number;
  maintenance: boolean;
  admins: number;
}

function Stat({ icon, label, value, sub }: { icon: ReactNode; label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="card relative overflow-hidden p-5">
      <span aria-hidden className="bg-grad absolute -end-8 -top-8 h-24 w-24 rounded-full opacity-15 blur-2xl" />
      <span className="text-accent">{icon}</span>
      <p className="mt-3 text-2xl font-extrabold tabular-nums tracking-tight text-ink sm:text-3xl">{value}</p>
      <p className="text-sm font-medium text-ink-2">{label}</p>
      {sub && <p className="mt-1 text-xs text-ink-3">{sub}</p>}
    </div>
  );
}

export function Overview({ me, go }: { me: AdminMe; go: (s: string) => void }) {
  const { data, error } = useAdminResource<Stats>("/api/admin/stats");
  const warnings: { text: string; to?: string }[] = [];
  if (me.backend === "memory") warnings.push({ text: "Running on the in-memory development store — data resets on restart. Add Firebase Admin credentials for production." });
  if (me.encryption !== "configured") warnings.push({ text: "DEFTLY_ENCRYPTION_KEY isn't set — API keys are encrypted with a development key. Set it before going live." });
  if (me.pushDelivery === "simulated") warnings.push({ text: "Push notifications are simulated (no Firebase credentials)." });
  if (data?.maintenance) warnings.push({ text: "Maintenance mode is ON — AI features are paused for users.", to: "site" });
  if (data && data.integrations.configured.length === 0) warnings.push({ text: "No AI providers are connected yet, so AI features are hidden from users.", to: "integrations" });

  return (
    <div className="grid gap-4">
      <ErrorNote error={error} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
        {data ? (
          <>
            <Stat icon={<Users className="h-6 w-6" />} label="Accounts" value={`${data.users.count}${data.users.capped ? "+" : ""}`} />
            <Stat icon={<Sparkles className="h-6 w-6" />} label="AI requests today (UTC)" value={data.aiRequestsToday} />
            <Stat icon={<Bell className="h-6 w-6" />} label="Devices for notifications" value={data.devices} />
            <Stat icon={<Blocks className="h-6 w-6" />} label="AI providers connected" value={`${data.integrations.configured.length}/${data.integrations.total}`} sub={data.integrations.configured.join(", ") || "None yet"} />
            <Stat icon={<Wrench className="h-6 w-6" />} label="Tools enabled" value={`${data.toolsEnabled}/6`} />
            <Stat icon={<ShieldCheck className="h-6 w-6" />} label="Extra admins" value={data.admins} />
          </>
        ) : (
          [0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-36 rounded-[24px]" />)
        )}
      </div>
      {warnings.length > 0 && (
        <div className="card divide-y divide-line p-0">
          {warnings.map((w) => (
            <p key={w.text} className="flex items-start gap-3 p-4 text-sm text-ink-2">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <span className="flex-1">{w.text}</span>
              {w.to && (
                <button type="button" className="font-semibold text-accent hover:underline" onClick={() => go(w.to!)}>
                  Fix
                </button>
              )}
            </p>
          ))}
        </div>
      )}
      <div className="card flex items-center gap-3 p-4 text-sm text-ink-2">
        <Cpu className="h-4 w-4 text-ink-3" /> Data store: <strong className="text-ink">{me.backend}</strong> · Push: <strong className="text-ink">{me.pushDelivery}</strong> · Key encryption:{" "}
        <strong className="text-ink">{me.encryption}</strong>
      </div>
    </div>
  );
}
