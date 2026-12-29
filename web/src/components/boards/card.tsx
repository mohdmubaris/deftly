"use client";
import { Check, Download, FileText, Link2, Plus, X } from "lucide-react";
import { memo, useLayoutEffect, useRef } from "react";
import { newId, tableHeight, tableWidth, todoHeight, type Item } from "@/lib/boards/model";
import type { BoardsDb } from "@/lib/client/boards-db";
import type { DriveSync } from "@/lib/client/boards-drive";
import { cn } from "@/lib/utils/cn";
import { formatBytes } from "@/lib/utils/format";
import { useFileUrl } from "./files";

const TEXT = { 1: "text-[15px] leading-[22px]", 2: "text-[20px] leading-7", 3: "text-[30px] leading-9 tracking-[-0.01em]" } as const;
export const KIND_NAME: Record<Item["kind"], string> = { note: "Note", text: "Text", todo: "To-do list", image: "Photo", file: "File", link: "Link", table: "Table", group: "Group" };

export interface CardProps {
  item: Item;
  dx: number;
  dy: number;
  selected: boolean;
  editing: boolean;
  target: boolean;
  db: BoardsDb;
  drive: DriveSync | null;
  onPatch: (id: string, patch: Partial<Item>) => void;
  onDone: () => void;
}

/** One card on the canvas. Dragging and selecting are handled by the canvas; controls marked data-stop keep their own taps. */
export const Card = memo(function Card({ item: i, dx, dy, selected, editing, target, db, drive, onPatch, onDone }: CardProps) {
  const label = `${KIND_NAME[i.kind]}${i.text || i.file?.name ? `: ${(i.text || i.file!.name).slice(0, 60)}` : ""}`;
  return (
    <div
      data-item={i.id}
      data-kind={i.kind}
      role="group"
      aria-label={label}
      aria-current={selected || undefined}
      tabIndex={0}
      style={{ left: i.x + dx, top: i.y + dy, width: i.w, height: i.h, zIndex: i.kind === "group" ? 0 : dx || dy ? 2 : 1 }}
      className={cn(
        "absolute select-none rounded-[18px] outline-none focus-visible:ring-2 focus-visible:ring-accent",
        i.kind === "text" ? "" : `bd bd-${i.color ?? "plain"}`,
        i.kind === "group" && "bd-group rounded-[26px]",
        i.kind === "image" && "overflow-hidden",
        (dx || dy) && i.kind !== "group" && "shadow-[0_10px_28px_rgb(0_0_0/0.14)]",
        (selected || target) && "ring-2 ring-accent",
      )}
    >
      <Body i={i} editing={editing} db={db} drive={drive} onPatch={onPatch} onDone={onDone} />
    </div>
  );
});

function Body({ i, editing, db, drive, onPatch, onDone }: Pick<CardProps, "editing" | "db" | "drive" | "onPatch" | "onDone"> & { i: Item }) {
  const text = cn("whitespace-pre-wrap break-words text-ink", TEXT[i.size ?? 1], i.bold && "font-semibold", i.align === "center" && "text-center");
  switch (i.kind) {
    case "note":
    case "text":
      return editing ? (
        <Writer value={i.text ?? ""} label={KIND_NAME[i.kind]} className={cn(text, i.kind === "note" ? "p-4" : "p-2")} onChange={(t, need) => onPatch(i.id, { text: t, ...(need > i.h ? { h: need } : {}) })} onDone={onDone} />
      ) : (
        <p dir="auto" className={cn(text, "h-full overflow-hidden", i.kind === "note" ? "p-4" : "p-2", !i.text && "!text-ink-3")}>
          {i.text || (i.kind === "note" ? "Tap to write" : "Text")}
        </p>
      );
    case "group":
      return (
        <div data-grouphead className="flex h-14 items-center gap-2.5 px-4">
          <span className={cn("bd-dot h-2.5 w-2.5 shrink-0 rounded-full", (i.color ?? "plain") === "plain" && "!bg-ink-3")} />
          {editing ? (
            <input data-stop autoFocus dir="auto" aria-label="Group name" value={i.text ?? ""} maxLength={120} onChange={(e) => onPatch(i.id, { text: e.target.value })} onBlur={onDone} onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()} className="min-w-0 flex-1 bg-transparent text-lg font-semibold text-ink outline-none" />
          ) : (
            <p dir="auto" className={cn("truncate text-lg font-semibold", i.text ? "text-ink" : "text-ink-3")}>{i.text || "Group name"}</p>
          )}
        </div>
      );
    case "todo":
      return <Todo i={i} onPatch={onPatch} />;
    case "table":
      return <Table i={i} onPatch={onPatch} />;
    case "image":
      return <Picture i={i} db={db} drive={drive} />;
    case "file":
      return (
        <div className="flex h-full items-center gap-3 px-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-accent">
            <FileText className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-ink">{i.file?.name}</p>
            <p className="text-xs text-ink-2">{formatBytes(i.file?.size ?? 0)}</p>
          </div>
          <Download className="h-4 w-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
        </div>
      );
    case "link": {
      const host = i.url ? new URL(i.url).hostname.replace(/^www\./, "") : "";
      return (
        <div className="flex h-full items-center gap-3 px-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-surface-2 text-accent">
            <Link2 className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p dir="auto" className="truncate text-sm font-medium text-ink">{i.text || host}</p>
            <p className="truncate text-xs text-ink-2">{host}</p>
          </div>
        </div>
      );
    }
  }
}

function Writer({ value, label, className, onChange, onDone }: { value: string; label: string; className: string; onChange: (v: string, need: number) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const t = ref.current;
    t?.focus({ preventScroll: true });
    t?.setSelectionRange(t.value.length, t.value.length);
  }, []);
  return (
    <textarea
      ref={ref}
      data-stop
      dir="auto"
      aria-label={label}
      value={value}
      maxLength={20_000}
      placeholder="Write something"
      onChange={(e) => onChange(e.target.value, e.target.scrollHeight + 2)}
      onBlur={onDone}
      onKeyDown={(e) => e.key === "Escape" && onDone()}
      className={cn("block h-full w-full select-text resize-none overflow-hidden bg-transparent outline-none placeholder:text-ink-3", className)}
    />
  );
}

function Title({ i, onPatch, placeholder }: { i: Item; onPatch: CardProps["onPatch"]; placeholder: string }) {
  return (
    <div className="flex h-12 items-center px-4">
      <input data-stop dir="auto" aria-label={`${placeholder} title`} value={i.text ?? ""} placeholder={placeholder} maxLength={120} onChange={(e) => onPatch(i.id, { text: e.target.value })} className="w-3/5 min-w-0 truncate bg-transparent text-[15px] font-semibold text-ink outline-none placeholder:text-ink-3" />
    </div>
  );
}

function Todo({ i, onPatch }: { i: Item; onPatch: CardProps["onPatch"] }) {
  const list = i.checks ?? [];
  const box = useRef<HTMLUListElement>(null);
  const set = (checks: typeof list) => onPatch(i.id, { checks, h: Math.max(i.h, todoHeight(checks.length)) });
  const add = (at = list.length) => {
    set([...list.slice(0, at), { id: newId(), t: "", d: false }, ...list.slice(at)]);
    window.setTimeout(() => box.current?.querySelectorAll<HTMLInputElement>("input")[at]?.focus({ preventScroll: true }), 30);
  };
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <Title i={i} onPatch={onPatch} placeholder="To-do" />
      <ul ref={box} className="min-h-0 px-2">
        {list.map((c, n) => (
          <li key={c.id} className="flex h-9 items-center">
            <button type="button" data-stop role="checkbox" aria-checked={c.d} aria-label={c.t || "To-do"} onClick={() => set(list.map((x) => (x.id === c.id ? { ...x, d: !x.d } : x)))} className="grid h-9 w-9 shrink-0 place-items-center">
              <span className={cn("grid h-5 w-5 place-items-center rounded-[7px] border transition-colors", c.d ? "border-accent bg-accent text-accent-ink" : "border-line-strong bg-surface")}>{c.d && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
            </button>
            <input
              data-stop
              dir="auto"
              aria-label={`Item ${n + 1}`}
              value={c.t}
              placeholder="Write a task"
              maxLength={500}
              onChange={(e) => set(list.map((x) => (x.id === c.id ? { ...x, t: e.target.value } : x)))}
              onKeyDown={(e) => {
                if (e.key === "Enter") add(n + 1);
                if (e.key === "Backspace" && !c.t && list.length > 1) {
                  e.preventDefault();
                  set(list.filter((x) => x.id !== c.id));
                }
              }}
              className={cn("min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3", c.d ? "text-ink-3 line-through" : "text-ink")}
            />
          </li>
        ))}
      </ul>
      <button type="button" data-stop onClick={() => add()} className="mx-2 flex h-9 w-fit shrink-0 items-center gap-2 rounded-[12px] px-2.5 text-sm text-ink-2 hover:text-ink">
        <Plus className="h-4 w-4" /> Add a task
      </button>
    </div>
  );
}

function Table({ i, onPatch }: { i: Item; onPatch: CardProps["onPatch"] }) {
  const { cols, rows } = i.table!;
  const cell = "h-9 w-full min-w-0 bg-transparent px-3 text-sm outline-none focus:bg-accent/8";
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <Title i={i} onPatch={onPatch} placeholder="Table" />
      <div className="mx-3 min-h-0 overflow-hidden rounded-[12px] border border-line bg-surface">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr>
              {cols.map((c, n) => (
                <th key={n} className="border-b border-line bg-surface-2 p-0 [&:not(:last-child)]:border-e">
                  <input data-stop dir="auto" aria-label={`Column ${n + 1}`} value={c} maxLength={120} onChange={(e) => onPatch(i.id, { table: { cols: cols.map((x, k) => (k === n ? e.target.value : x)), rows } })} className={cn(cell, "font-semibold text-ink")} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, y) => (
              <tr key={y} className="[&:not(:last-child)]:border-b [&]:border-line">
                {cols.map((_, x) => (
                  <td key={x} className="border-line p-0 [&:not(:last-child)]:border-e">
                    <input data-stop dir="auto" aria-label={`Row ${y + 1}, ${cols[x] || `column ${x + 1}`}`} value={r[x] ?? ""} maxLength={2000} onChange={(e) => onPatch(i.id, { table: { cols, rows: rows.map((q, k) => (k === y ? cols.map((_c, j) => (j === x ? e.target.value : (q[j] ?? ""))) : q)) } })} className={cn(cell, "text-ink")} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex h-11 shrink-0 items-center gap-1 px-2 text-sm text-ink-2">
        <button type="button" data-stop disabled={rows.length >= 500} onClick={() => onPatch(i.id, { table: { cols, rows: [...rows, cols.map(() => "")] }, h: Math.max(i.h, tableHeight(rows.length + 1)) })} className="flex h-9 items-center gap-1.5 rounded-[12px] px-2.5 hover:text-ink">
          <Plus className="h-4 w-4" /> Row
        </button>
        <button type="button" data-stop disabled={cols.length >= 20} onClick={() => onPatch(i.id, { table: { cols: [...cols, ""], rows: rows.map((r) => [...r, ""]) }, w: Math.max(i.w, tableWidth(cols.length + 1)) })} className="flex h-9 items-center gap-1.5 rounded-[12px] px-2.5 hover:text-ink">
          <Plus className="h-4 w-4" /> Column
        </button>
        {rows.length > 1 && (
          <button type="button" data-stop onClick={() => onPatch(i.id, { table: { cols, rows: rows.slice(0, -1) } })} className="flex h-9 items-center gap-1.5 rounded-[12px] px-2.5 hover:text-ink">
            <X className="h-4 w-4" /> Last row
          </button>
        )}
      </div>
    </div>
  );
}

function Picture({ i, db, drive }: { i: Item; db: BoardsDb; drive: DriveSync | null }) {
  const { url, missing } = useFileUrl(db, drive, i.file);
  // eslint-disable-next-line @next/next/no-img-element -- the person's own picture from this device
  if (url) return <img src={url} alt={i.file?.name ?? "Photo"} draggable={false} className="h-full w-full object-cover" />;
  return <div className={cn("grid h-full place-items-center p-4 text-center text-sm text-ink-2", !missing && "skeleton")}>{missing && "This photo is on your other device. Connect Google Drive on both to see it here."}</div>;
}
