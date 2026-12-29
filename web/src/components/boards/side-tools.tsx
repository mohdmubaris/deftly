"use client";
import { ArrowDownToLine, ArrowUpToLine, Bell, Copy, CornerLeftUp, Ellipsis, Folder, FolderInput, GripVertical, Lock, LockOpen, MessageSquareText, Paperclip, Tag, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { COLORS, type Color, type Item } from "@/lib/boards/model";
import { cn } from "@/lib/utils/cn";

type Box = { x: number; y: number; w: number; h: number };

/** The small strip beside a chosen card: move it, note, attach, copy, delete. */
export function SideTools({ box, screen, canAttach, locked, notes, onNote, onAttach, onCopy, onDelete, onMore }: { box: Box; screen: { w: number; h: number }; canAttach: boolean; locked: boolean; notes: boolean; onNote: () => void; onAttach: () => void; onCopy: () => void; onDelete: () => void; onMore: () => void }) {
  const count = 4 + Number(notes) + Number(canAttach);
  const [W, H] = [44, count * 40 + 8];
  const top = Math.min(Math.max(76, box.y), Math.max(76, screen.h - H - 104));
  // Left of the card when there's room, else right, else on top of it.
  const left = box.x - W - 14 >= 6 ? box.x - W - 14 : box.x + box.w + 26 + W <= screen.w ? box.x + box.w + 26 : null;
  const flat = left === null;
  const style = flat ? { left: Math.min(Math.max(8, box.x), Math.max(8, screen.w - H - 8)), top: box.y - 60 >= 72 ? box.y - 60 : Math.min(box.y + box.h + 22, screen.h - 156) } : { left, top };
  return (
    <div role="toolbar" aria-label="Element" aria-orientation={flat ? "horizontal" : "vertical"} data-testid="side-tools" data-chrome className={cn("glass absolute z-[4] flex rounded-[16px] p-1", !flat && "flex-col")} style={style}>
      <button type="button" data-grip aria-label={locked ? "Locked" : "Drag to move"} title={locked ? "Locked" : "Drag to move"} disabled={locked} className="grid h-10 w-9 cursor-grab touch-none place-items-center rounded-[12px] text-ink hover:bg-surface-2 active:cursor-grabbing disabled:opacity-35">
        <GripVertical className="h-5 w-5" />
      </button>
      {notes && <Small label="Add a small note" icon={MessageSquareText} onClick={onNote} />}
      {canAttach && <Small label="Attach files" icon={Paperclip} onClick={onAttach} />}
      <Small label="Duplicate" icon={Copy} onClick={onCopy} />
      <Small label="Delete" icon={Trash2} danger onClick={onDelete} />
      <Small label="More" icon={Ellipsis} onClick={onMore} />
    </div>
  );
}
function Small({ label, icon: Icon, danger, onClick }: { label: string; icon: typeof Copy; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={cn("grid h-10 w-9 place-items-center rounded-[12px] hover:bg-surface-2", danger ? "text-danger" : "text-ink")}>
      <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
    </button>
  );
}

/** Small notes on a card, opened from its corner. */
export function Memos({ item, at, screen, me, canEdit, canClear, onChange, onClose }: { item: Item; at: { x: number; y: number }; screen: { w: number; h: number }; me: string; canEdit: boolean; canClear: boolean; onChange: (memos: Item["memos"]) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const list = item.memos ?? [];
  const w = Math.min(288, screen.w - 16);
  return (
    <div role="dialog" aria-label="Small notes" data-testid="memos" data-chrome className="glass absolute z-[5] rounded-[20px] p-3" style={{ width: w, left: Math.min(Math.max(8, at.x - 20), screen.w - w - 8), top: Math.min(Math.max(72, at.y + 14), Math.max(72, screen.h - 330)) }}>
      <div className="flex items-center justify-between ps-1">
        <p className="text-sm font-semibold text-ink">Small notes</p>
        <button type="button" aria-label="Close" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-[12px] text-ink-2 hover:text-ink">
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="max-h-40 overflow-y-auto">
        {list.map((m) => (
          <li key={m.id} className="flex items-start gap-1 rounded-[12px] px-1 py-1.5">
            <div className="min-w-0 flex-1">
              <p dir="auto" className="whitespace-pre-wrap break-words text-sm leading-5 text-ink">{m.t}</p>
              <p className="text-xs text-ink-2">{m.by} · {new Date(m.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
            </div>
            {canEdit && (canClear || m.by === me) && (
              <button type="button" aria-label="Delete this note" onClick={() => onChange(list.filter((x) => x.id !== m.id))} className="grid h-8 w-8 shrink-0 place-items-center text-ink-3 hover:text-danger">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          className="mt-1.5 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t) return;
            onChange([...list, { id: crypto.randomUUID(), t, by: me.slice(0, 80), at: Date.now() }].slice(-50));
            setText("");
          }}
        >
          <input autoFocus dir="auto" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onClose()} aria-label="Write a small note" placeholder="Write a small note" className="h-11 min-w-0 flex-1 rounded-[14px] border border-line bg-surface px-3 text-base text-ink outline-none focus:border-accent" />
          <Button type="submit" className="!px-3.5" disabled={!text.trim()}>Add</Button>
        </form>
      )}
    </div>
  );
}

/** Less common actions for the chosen cards. */
export function MorePanel({ chosen, folders, inFolder, tagging, canFolder, onTags, onLock, onOrder, onNewFolder, onMove, onRemind }: { chosen: Item[]; folders: Item[]; inFolder: boolean; tagging: boolean; canFolder: boolean; onTags: (t: NonNullable<Item["tags"]>) => void; onLock: () => void; onOrder: (to: "front" | "back") => void; onNewFolder: () => void; onMove: (folder: string | null) => void; onRemind?: () => void }) {
  const [tag, setTag] = useState("");
  const [color, setColor] = useState<Color>("green");
  const tags = chosen[0]?.tags ?? [];
  const locked = chosen.every((i) => i.lock);
  return (
    <>
      <h2 className="text-lg font-semibold text-ink">{chosen.length === 1 ? "This element" : `${chosen.length} elements`}</h2>
      {tagging && <>
      <p className="mt-4 flex items-center gap-2 text-sm text-ink-2"><Tag className="h-4 w-4" /> Tags</p>
      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <button key={t.t} type="button" aria-label={`Remove tag ${t.t}`} onClick={() => onTags(tags.filter((x) => x.t !== t.t))} className={cn("flex h-9 items-center gap-1.5 rounded-[12px] px-3 text-sm font-medium text-white", `bd-${t.c}`)} style={{ background: t.c === "plain" ? "#57524b" : "color-mix(in oklab, var(--h) 82%, #000)" }}>
              {t.t} <X className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
      )}
      <form
        className="mt-2 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const t = tag.trim().slice(0, 40);
          if (!t) return;
          onTags([...tags.filter((x) => x.t !== t), { t, c: color }].slice(-8));
          setTag("");
        }}
      >
        <input value={tag} maxLength={40} dir="auto" onChange={(e) => setTag(e.target.value)} aria-label="New tag" placeholder="Urgent, Paid, Waiting" className="h-11 min-w-0 flex-1 basis-40 rounded-[14px] border border-line bg-surface px-3 text-base text-ink outline-none focus:border-accent" />
        <span className="flex">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Tag colour ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className="grid h-11 w-8 place-items-center">
              <span className={cn("bd-dot h-5 w-5 rounded-full", `bd-${c}`, c === "plain" && "!bg-ink-2", color === c && "ring-2 ring-ink ring-offset-2 ring-offset-surface")} />
            </button>
          ))}
        </span>
        <Button type="submit" disabled={!tag.trim()}>Add tag</Button>
      </form>
      </>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        {onRemind && <Act icon={Bell} onClick={onRemind}>{chosen[0]?.r ? "Change reminder" : "Remind me"}</Act>}
        {canFolder && <Act icon={Folder} onClick={onNewFolder}>Put in a new folder</Act>}
        {inFolder && <Act icon={CornerLeftUp} onClick={() => onMove(null)}>Move out of folder</Act>}
        <Act icon={locked ? LockOpen : Lock} onClick={onLock}>{locked ? "Unlock" : "Lock in place"}</Act>
        <Act icon={ArrowUpToLine} onClick={() => onOrder("front")}>Bring to front</Act>
        <Act icon={ArrowDownToLine} onClick={() => onOrder("back")}>Send to back</Act>
      </div>
      {folders.length > 0 && (
        <>
          <p className="mt-4 flex items-center gap-2 text-sm text-ink-2"><FolderInput className="h-4 w-4" /> Move to folder</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {folders.map((f) => (
              <button key={f.id} type="button" onClick={() => onMove(f.id)} className="h-11 max-w-full truncate rounded-[14px] border border-line bg-surface px-3.5 text-sm font-medium text-ink hover:border-line-strong">
                {f.text || "New folder"}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
function Act({ icon: Icon, onClick, children }: { icon: typeof Copy; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-surface px-3.5 text-start text-sm font-medium text-ink hover:border-line-strong">
      <Icon className="h-[18px] w-[18px] shrink-0 text-ink-2" strokeWidth={1.75} /> {children}
    </button>
  );
}
