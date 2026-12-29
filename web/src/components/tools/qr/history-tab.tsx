"use client";
import { Copy, Download, Pencil, Search, Trash } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { downloadBlob } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { deleteCode, listCodes, LOCAL_CHANGE_EVENT, updateCodeNote, type CodeRecord } from "@/lib/client/local-store";
import { FORMAT_LABEL } from "./decode";
import { codesToCsv, KIND_LABEL, parsePayload, type ParsedKind } from "./payloads";
import { copyText } from "./result-sheet";

type Filter = "all" | "scanned" | "created" | ParsedKind;

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function NoteEditor({ rec }: { rec: CodeRecord }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(rec.note);
  const save = async () => {
    setEditing(false);
    if (value === rec.note) return;
    try {
      await updateCodeNote(rec.id, value.trim());
      haptic("success");
    } catch {
      toast.error("Couldn't save the note.");
    }
  };
  if (editing)
    return (
      <Input
        autoFocus
        aria-label="Note"
        value={value}
        maxLength={500}
        placeholder="Add a note"
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") void save();
          if (e.key === "Escape") {
            setValue(rec.note);
            setEditing(false);
          }
        }}
        className="h-9 text-sm"
        data-testid="qr-history-note-input"
      />
    );
  return (
    <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1.5 text-start text-sm text-ink-2 hover:text-ink" data-testid="qr-history-note">
      <Pencil className="h-3.5 w-3.5 shrink-0" />
      {rec.note ? <span dir="auto">{rec.note}</span> : <span className="text-ink-3">Add a note</span>}
    </button>
  );
}

export function HistoryTab() {
  const [items, setItems] = useState<CodeRecord[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(() => {
    listCodes()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(LOCAL_CHANGE_EVENT, load);
    return () => window.removeEventListener(LOCAL_CHANGE_EVENT, load);
  }, [load]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (items ?? [])
      .map((r) => ({ rec: r, kind: parsePayload(r.text).kind }))
      .filter(({ rec, kind }) => (filter === "all" ? true : filter === "scanned" || filter === "created" ? rec.kind === filter : kind === filter))
      .filter(({ rec }) => !needle || rec.text.toLowerCase().includes(needle) || rec.note.toLowerCase().includes(needle));
  }, [items, q, filter]);

  const exportCsv = () => {
    const csv = codesToCsv(rows.map(({ rec, kind }) => ({ createdAt: rec.createdAt, kind: KIND_LABEL[kind], format: rec.format, text: rec.text, note: rec.note })));
    downloadBlob(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }), "snapdeft-codes.csv");
    haptic("success");
    toast.success("Exported 📄", { description: "Saved to your Downloads." });
  };

  const remove = async (id: string) => {
    try {
      await deleteCode(id);
      haptic("tick");
      toast.success("Deleted 🗑️");
    } catch {
      toast.error("Couldn't delete that item.");
    }
  };

  if (items === null)
    return (
      <div className="space-y-3" aria-busy>
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-20" />
        ))}
      </div>
    );

  if (items.length === 0)
    return (
      <div className="py-10 text-center" data-testid="qr-history-empty">
        <p className="text-4xl" aria-hidden>📭</p>
        <p className="mt-3 font-semibold text-ink">No codes yet</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-2">Codes you scan or create show up here — kept only in this browser. Turn on “Keep results in this browser” below to save them.</p>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input aria-label="Search history" placeholder="Search codes and notes" value={q} onChange={(e) => setQ(e.target.value)} className="ps-10" data-testid="qr-history-search" />
        </div>
        <Select aria-label="Filter by type" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="sm:w-44" data-testid="qr-history-filter">
          <option value="all">All</option>
          <option value="scanned">Scanned</option>
          <option value="created">Created</option>
          {(Object.keys(KIND_LABEL) as ParsedKind[]).map((k) => (
            <option key={k} value={k}>{KIND_LABEL[k]}</option>
          ))}
        </Select>
        <Button variant="secondary" onClick={exportCsv} disabled={!rows.length} data-testid="qr-history-export">
          <Download className="h-4 w-4" /> CSV
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-ink-2">Nothing matches 🔍</p>
      ) : (
        <ul className="space-y-2" data-testid="qr-history-list">
          {rows.map(({ rec, kind }) => (
            <li key={rec.id} className="rounded-[18px] border border-line bg-surface p-4" data-testid="qr-history-item">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge>{KIND_LABEL[kind]}</Badge>
                    <Badge tone="neutral">{rec.kind === "created" ? "Created" : FORMAT_LABEL(rec.format)}</Badge>
                    <span className="text-xs text-ink-3">{dateFmt.format(rec.createdAt)}</span>
                  </div>
                  <p className="line-clamp-2 break-all font-mono text-sm text-ink" dir="auto">{rec.text}</p>
                  <NoteEditor key={rec.note} rec={rec} />
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" aria-label="Copy" onClick={() => copyText(rec.text)} data-testid="qr-history-copy">
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => remove(rec.id)} data-testid="qr-history-delete">
                    <Trash className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
