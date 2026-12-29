"use client";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/field";
import { ErrorNote, Panel, useAdminResource, when } from "./shared";

interface AuditEntry {
  id?: string;
  at: string;
  actor: string;
  action: string;
  target?: string;
  details?: Record<string, unknown>;
}

export function AuditSection() {
  const { data, error } = useAdminResource<{ entries: AuditEntry[] }>("/api/admin/audit", 15_000);
  const [q, setQ] = useState("");
  const rows = useMemo(() => (data?.entries ?? []).filter((e) => JSON.stringify(e).toLowerCase().includes(q.toLowerCase())), [data, q]);
  return (
    <Panel
      title="Activity log"
      description="Every change made in this dashboard, and account deletions. Newest first."
      actions={
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" className="h-10 ps-9" aria-label="Filter activity" />
        </div>
      }
    >
      <ErrorNote error={error} />
      {!data ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-10" />)}</div>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-ink-2">No activity yet.</p>
      ) : (
        <ol className="relative ms-2 border-s border-line" data-testid="audit-list">
          {rows.map((e, i) => (
            <li key={e.id ?? i} className="relative ps-5 pb-4">
              <span className="bg-accent absolute -start-[5px] top-1.5 h-2.5 w-2.5 rounded-full" />
              <p className="text-sm text-ink">
                <strong>{e.actor}</strong> <code className="rounded bg-surface-2 px-1.5 py-0.5 text-xs">{e.action}</code> {e.target && <span className="text-ink-2">→ {e.target}</span>}
              </p>
              {e.details && Object.keys(e.details).length > 0 && <p className="mt-0.5 break-all font-mono text-xs text-ink-3">{JSON.stringify(e.details)}</p>}
              <p className="text-xs text-ink-3">{when(e.at)}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
