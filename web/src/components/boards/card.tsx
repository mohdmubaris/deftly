"use client";
import { Bell, Check, Download, Ellipsis, FileText, Folder, Link2, Lock, Plus, X } from "lucide-react";
import { memo, useLayoutEffect, useRef } from "react";
import { ATTACH_ROW, look, newId, rowHeight, tableHeight, tableWidth, todoHeight, type FileRef, type Item } from "@/lib/boards/model";
import type { BoardsDb } from "@/lib/client/boards-db";
import type { DriveSync } from "@/lib/client/boards-drive";
import { cn } from "@/lib/utils/cn";
import { formatBytes } from "@/lib/utils/format";
import { useFileUrl } from "./files";
import { boxStyle, ShapeArt, textStyle } from "./look";
import { Mini } from "./mini";
import { whenShort } from "./reminders";

export const KIND_NAME: Record<Item["kind"], string> = { note: "Note", text: "Text", todo: "To-do list", image: "Photo", file: "File", link: "Link", table: "Table", group: "Section", folder: "Folder", shape: "Shape" };

export interface CardProps {
  item: Item;
  dx: number;
  dy: number;
  selected: boolean;
  editing: boolean;
  target: boolean;
  /** Can this person change the board? */
  ro: boolean;
  /** Color of someone else who has this card selected. */
  held?: string;
  /** What's in it, for folders. */
  inside?: Item[];
  db: BoardsDb;
  drive: DriveSync | null;
  onPatch: (id: string, patch: Partial<Item>) => void;
  onDone: () => void;
  onOpenFile: (f: FileRef) => void;
  /** Opens the reminder of this card, or of one task on it. Missing when reminders are off. */
  onRemind?: (id: string, task?: string) => void;
}

/** One card on the canvas. Dragging and selecting are handled by the canvas; controls marked data-stop keep their own taps. */
export const Card = memo(function Card({ item: i, dx, dy, selected, editing, target, ro, held, inside, db, drive, onPatch, onDone, onOpenFile, onRemind }: CardProps) {
  const label = `${KIND_NAME[i.kind]}${i.text || i.file?.name ? `: ${(i.text || i.file!.name).slice(0, 60)}` : ""}`;
  return (
    <div
      data-item={i.id}
      data-kind={i.kind}
      role="group"
      aria-label={label}
      aria-current={selected || undefined}
      tabIndex={0}
      style={{ ...boxStyle(i), ...textStyle(i), left: i.x + dx, top: i.y + dy, width: i.w, height: i.h, ...(held && !selected ? { outline: `2px solid ${held}`, outlineOffset: 2 } : {}), zIndex: i.kind === "group" ? 0 : dx || dy ? 2 : 1 }}
      className={cn(
        "absolute flex select-none flex-col rounded-[18px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent",
        i.kind === "text" || i.kind === "shape" ? "" : `bd bd-${i.color ?? "plain"}`,
        i.kind === "group" && "bd-group rounded-[26px]",
        (i.kind === "image" || i.kind === "folder") && "overflow-hidden",
        (dx || dy) && i.kind !== "group" && "shadow-[0_10px_28px_rgb(0_0_0/0.14)]",
        (selected || target) && "ring-2 ring-accent",
      )}
    >
      {/* Someone who can only look can't type in the fields either */}
      <div className="relative min-h-0 flex-1" inert={ro || undefined}>
        <Body i={i} editing={editing} inside={inside} db={db} drive={drive} onPatch={onPatch} onDone={onDone} onRemind={onRemind} selected={selected} />
      </div>
      {!!i.files?.length && <Attached i={i} canRemove={!ro && selected} db={db} drive={drive} onPatch={onPatch} onOpenFile={onOpenFile} />}
      {!!i.tags?.length && (
        <div className="pointer-events-none absolute -top-3 start-3 flex max-w-[calc(100%-1.5rem)] gap-1 overflow-hidden" style={{ textDecorationLine: "none" }}>
          {i.tags.map((t) => (
            <span key={t.t} dir="auto" className={cn("truncate rounded-[8px] px-2 py-0.5 text-[12px] font-medium not-italic leading-[18px] text-white", `bd-${t.c}`)} style={{ background: t.c === "plain" ? "#57524b" : "color-mix(in oklab, var(--h) 82%, #000)", fontFamily: "var(--font-geist-sans), sans-serif" }}>
              {t.t}
            </span>
          ))}
        </div>
      )}
      {!!i.r && onRemind && (
        <button type="button" data-stop disabled={ro} data-testid="card-reminder" aria-label={`Reminder: ${whenShort(i.r)}`} onClick={() => onRemind(i.id)} className="absolute -bottom-3 end-3 flex h-6 items-center gap-1 rounded-[8px] border border-line bg-surface px-2 text-[12px] font-medium not-italic text-ink before:absolute before:-inset-2" style={{ fontFamily: "var(--font-geist-sans), sans-serif" }}>
          <Bell className="h-3 w-3 text-accent" /> <Due at={i.r} />
        </button>
      )}
      {i.lock && selected && <Lock className="absolute end-2.5 top-2.5 h-4 w-4 text-ink-3" aria-label="Locked" />}
    </div>
  );
});

/** When it rings, dimmed once it has. */
function Due({ at }: { at: number }) {
  return <span suppressHydrationWarning>{whenShort(at)}</span>;
}

/** Photos and files attached to a card. Tap one to open it. */
function Attached({ i, canRemove, db, drive, onPatch, onOpenFile }: Pick<CardProps, "db" | "drive" | "onPatch" | "onOpenFile"> & { i: Item; canRemove: boolean }) {
  return (
    <ul className="shrink-0 px-2 pb-2 text-start not-italic" style={{ height: i.files!.length * ATTACH_ROW, textDecorationLine: "none" }} aria-label="Attachments">
      {i.files!.map((f) => (
        <li key={f.id} data-stop className="flex h-11 items-center pt-1">
          <button type="button" data-attached={f.id} onClick={() => onOpenFile(f)} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[12px] border border-line bg-surface/70 px-1.5 text-start hover:border-line-strong">
            <Thumb f={f} db={db} drive={drive} />
            <span className="min-w-0 flex-1 truncate text-[13px] font-medium leading-5 text-ink">{f.name}</span>
          </button>
          {canRemove && (
            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onPatch(i.id, { files: i.files!.filter((x) => x.id !== f.id), h: Math.max(48, i.h - ATTACH_ROW) })} className="grid h-10 w-9 shrink-0 place-items-center text-ink-2 hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
function Thumb({ f, db, drive }: { f: FileRef; db: BoardsDb; drive: DriveSync | null }) {
  const picture = f.type.startsWith("image/");
  const { url } = useFileUrl(db, drive, picture ? f : undefined);
  // eslint-disable-next-line @next/next/no-img-element -- the person's own picture
  if (picture && url) return <img src={url} alt="" draggable={false} className="h-7 w-7 shrink-0 rounded-[8px] object-cover" />;
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] bg-surface-2 text-accent">
      <FileText className="h-4 w-4" strokeWidth={1.75} />
    </span>
  );
}

function Body({ i, editing, selected, inside, db, drive, onPatch, onDone, onRemind }: Pick<CardProps, "editing" | "selected" | "inside" | "db" | "drive" | "onPatch" | "onDone" | "onRemind"> & { i: Item }) {
  const text = "whitespace-pre-wrap break-words";
  const extra = (i.files?.length ?? 0) * ATTACH_ROW;
  const va = { top: "", middle: "flex flex-col justify-center", bottom: "flex flex-col justify-end" }[look(i).va];
  switch (i.kind) {
    case "note":
    case "text":
      return editing ? (
        <Writer value={i.text ?? ""} label={KIND_NAME[i.kind]} className={cn(text, i.kind === "note" ? "p-4" : "p-2")} onChange={(t, need) => onPatch(i.id, { text: t, ...(need + extra > i.h ? { h: need + extra } : {}) })} onDone={onDone} />
      ) : (
        <div className={cn("h-full overflow-hidden", i.kind === "note" ? "p-4" : "p-2", va)}>
          <p dir="auto" className={cn(text, !i.text && "text-ink-3")}>{i.text || (i.kind === "note" ? "Tap to write" : "Text")}</p>
        </div>
      );
    case "shape":
      return (
        <>
          <ShapeArt i={i} />
          {editing ? (
            <Writer value={i.text ?? ""} label="Shape text" className={cn(text, "relative p-4")} onChange={(t) => onPatch(i.id, { text: t })} onDone={onDone} />
          ) : (
            <div className={cn("relative h-full overflow-hidden p-4", va)}>
              <p dir="auto" className={text}>{i.text}</p>
            </div>
          )}
        </>
      );
    case "folder":
      return (
        <div className="flex h-full flex-col">
          <Mini b={{ items: inside ?? [] }} folder={i.id} className="!h-auto min-h-0 flex-1" />
          <div className="flex h-14 shrink-0 items-center gap-2 border-t border-line px-3.5 text-start">
            <Folder className="h-5 w-5 shrink-0 text-accent" strokeWidth={1.75} />
            {editing ? (
              <input data-stop autoFocus dir="auto" aria-label="Folder name" value={i.text ?? ""} maxLength={120} onChange={(e) => onPatch(i.id, { text: e.target.value })} onBlur={onDone} onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()} className="min-w-0 flex-1 bg-transparent outline-none" />
            ) : (
              <span dir="auto" className="min-w-0 flex-1 truncate">{i.text || "New folder"}</span>
            )}
            <span className="tabular text-xs font-normal text-ink-2">{inside?.filter((x) => x.in === i.id).length ?? 0}</span>
            <button type="button" data-stop data-pick aria-label="Folder options" className="-me-2 grid h-9 w-8 shrink-0 place-items-center text-ink-2 hover:text-ink">
              <Ellipsis className="h-4 w-4" />
            </button>
          </div>
        </div>
      );
    case "group":
      return (
        <div data-grouphead className="flex h-14 items-center gap-2.5 px-4">
          <span className={cn("bd-dot h-2.5 w-2.5 shrink-0 rounded-full", (i.color ?? "plain") === "plain" && "!bg-ink-3")} />
          {editing ? (
            <input data-stop autoFocus dir="auto" aria-label="Section name" value={i.text ?? ""} maxLength={120} onChange={(e) => onPatch(i.id, { text: e.target.value })} onBlur={onDone} onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()} className="min-w-0 flex-1 bg-transparent text-[1.2em] font-semibold outline-none" />
          ) : (
            <p dir="auto" className={cn("truncate text-[1.2em] font-semibold", !i.text && "text-ink-3")}>{i.text || "Section name"}</p>
          )}
        </div>
      );
    case "todo":
      return <Todo i={i} selected={selected} onPatch={onPatch} onRemind={onRemind} />;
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
            <p className="truncate text-[0.95em] font-medium">{i.file?.name}</p>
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
            <p dir="auto" className="truncate text-[0.95em] font-medium">{i.text || host}</p>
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
      <input data-stop dir="auto" aria-label={`${placeholder} title`} value={i.text ?? ""} placeholder={placeholder} maxLength={120} onChange={(e) => onPatch(i.id, { text: e.target.value })} className="w-3/5 min-w-0 truncate bg-transparent text-[1em] font-semibold outline-none placeholder:text-ink-3" />
    </div>
  );
}

function Todo({ i, selected, onPatch, onRemind }: Pick<CardProps, "selected" | "onPatch" | "onRemind"> & { i: Item }) {
  const list = i.checks ?? [];
  const box = useRef<HTMLUListElement>(null);
  const px = look(i).px;
  const extra = (i.files?.length ?? 0) * ATTACH_ROW;
  const set = (checks: typeof list) => onPatch(i.id, { checks, h: Math.max(i.h, todoHeight(checks.length, px) + extra) });
  const add = (at = list.length) => {
    set([...list.slice(0, at), { id: newId(), t: "", d: false }, ...list.slice(at)]);
    window.setTimeout(() => box.current?.querySelectorAll<HTMLInputElement>("input")[at]?.focus({ preventScroll: true }), 30);
  };
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <Title i={i} onPatch={onPatch} placeholder="To-do" />
      <ul ref={box} className="min-h-0 px-2">
        {list.map((c, n) => (
          <li key={c.id} className="group/task flex items-center" style={{ height: rowHeight(px) }}>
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
              className={cn("min-w-0 flex-1 bg-transparent text-[1em] outline-none placeholder:text-ink-3", c.d && "text-ink-3 line-through")}
            />
            {onRemind && !c.d && (c.r || c.t) && (
              <button type="button" data-stop data-testid="task-reminder" aria-label={c.r ? `Reminder: ${whenShort(c.r)}` : `Remind me: ${c.t}`} title={c.r ? whenShort(c.r) : "Remind me"} onClick={() => onRemind(i.id, c.id)} className={cn("h-9 min-w-9 max-w-[45%] shrink-0 items-center justify-center gap-1 px-1.5 text-[12px] font-medium", c.r ? "flex text-ink-2" : "text-ink-3 hover:text-ink group-focus-within/task:flex group-hover/task:flex", !c.r && (selected ? "flex" : "hidden"))}>
                <Bell className={cn("h-4 w-4 shrink-0", c.r && "text-accent")} strokeWidth={1.75} />
                {c.r && i.w >= 280 && <span className="truncate"><Due at={c.r} /></span>}
              </button>
            )}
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
  const cell = "h-9 w-full min-w-0 bg-transparent px-3 text-[0.93em] outline-none focus:bg-accent/8";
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
  return <div className={cn("grid h-full place-items-center p-4 text-center text-sm text-ink-2", !missing && "skeleton")}>{missing && "This photo is on another device. It shows up here once Google Drive is connected there."}</div>;
}
