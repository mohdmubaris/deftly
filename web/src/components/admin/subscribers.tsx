"use client";
import { Download, FileSpreadsheet, Trash } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { downloadBlob } from "@/lib/client/files";
import { ErrorNote, notifyError, Panel, useAdminApi, useAdminResource, when } from "./shared";

interface Data {
  total: number;
  subscribers: { id: string; email: string; source: string; subscribedAt: string }[];
}

export function SubscribersSection() {
  const call = useAdminApi();
  const { data, error, reload } = useAdminResource<Data>("/api/admin/subscribers", 15_000);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const list = data?.subscribers.filter((s) => s.email.includes(q.trim().toLowerCase())) ?? [];

  const exportAs = async (format: "csv" | "xlsx") => {
    setBusy(true);
    try {
      downloadBlob(await call<Blob>(`/api/admin/subscribers?format=${format}`), `snapdeft-subscribers-${new Date().toISOString().slice(0, 10)}.${format}`);
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string, email: string) => {
    if (!window.confirm(`Remove ${email} from the newsletter?`)) return;
    try {
      await call(`/api/admin/subscribers?id=${id}`, { method: "DELETE" });
      reload();
    } catch (e) {
      notifyError(e);
    }
  };

  return (
    <Panel
      title={data ? `${data.total} subscriber${data.total === 1 ? "" : "s"}` : "Subscribers"}
      description="People who signed up in the website footer or on the blog. Import the file into your email service; it includes each person's unsubscribe link, which every newsletter must contain."
      actions={
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={busy || !data?.total} onClick={() => exportAs("csv")} data-testid="subscribers-csv">
            <Download className="h-4 w-4" /> CSV
          </Button>
          <Button size="sm" variant="secondary" disabled={busy || !data?.total} onClick={() => exportAs("xlsx")}>
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </Button>
        </div>
      }
    >
      <ErrorNote error={error} />
      {!data && !error && <div className="skeleton h-40" />}
      {data && data.total === 0 && <p className="rounded-[18px] border border-dashed border-line p-6 text-center text-sm text-ink-3">No subscribers yet</p>}
      {data && data.total > 0 && (
        <>
          <Input placeholder="Search by email" aria-label="Search by email" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
          <ul className="mt-4 divide-y divide-line" data-testid="subscribers-list">
            {list.map((s) => (
              <li key={s.id} className="flex items-center gap-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate text-ink">{s.email}</span>
                <span className="hidden text-ink-3 sm:inline">{s.source}</span>
                <span className="tabular text-ink-3">{when(s.subscribedAt)}</span>
                <Button size="icon" variant="ghost" aria-label={`Remove ${s.email}`} onClick={() => remove(s.id, s.email)}>
                  <Trash className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
          {data.total > data.subscribers.length && <p className="mt-3 text-xs text-ink-3">Showing the latest {data.subscribers.length}. Downloads include everyone</p>}
        </>
      )}
    </Panel>
  );
}
