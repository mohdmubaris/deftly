"use client";
import { Archive, ArchiveRestore, Check, Hash, Pin, RotateCcw, Search, StickyNote, Trash2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Emoji3D } from "@/components/site/emoji3d";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { haptic } from "@/lib/client/haptics";
import { deleteNote, emptyTrash, newNotesId, putNote } from "@/lib/client/notes-db";
import { cn } from "@/lib/utils/cn";
import { MarkdownView } from "./markdown-view";
import { toggleTaskLine } from "./markdown-lite";
import { allTags, daysLeftInTrash, filterNotes, makeNote, NOTE_COLOR_VAR, type Note, type NoteColor } from "./notes-model";
import { ColorDots, NoteEditor } from "./note-editor";
import { Sheet } from "./sheet";

/** "First line\nrest" → title + body (a single line becomes the body). */
export function splitQuickNote(text: string): { title: string; body: string } {
  const t = text.trim();
  const nl = t.indexOf("\n");
  if (nl === -1) return { title: "", body: t };
  return { title: t.slice(0, nl).trim().slice(0, 300), body: t.slice(nl + 1).trim() };
}

export function QuickAdd({ onAdded, compact }: { onAdded?: (n: Note) => void; compact?: boolean }) {
  const [text, setText] = useState("");
  const [color, setColor] = useState<NoteColor>("butter");
  const save = async () => {
    if (!text.trim()) return;
    const now = Date.now();
    const n = makeNote(newNotesId(), now, { ...splitQuickNote(text), color });
    try {
      await putNote(n);
      haptic("success");
      setText("");
      onAdded?.(n);
    } catch (e) {
      toast.error((e as Error).message || "Couldn't save this note 😅");
    }
  };
  return (
    <div className="rounded-[24px] border border-line p-3 shadow-sm transition-colors" style={{ background: NOTE_COLOR_VAR[color] }}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void save();
          }
        }}
        rows={compact ? 3 : 2}
        placeholder="Jot something down… (first line becomes the title)"
        aria-label="Quick note"
        data-autofocus
        className="w-full resize-none bg-transparent px-2 py-1.5 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink-3"
        maxLength={50_000}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <ColorDots value={color} onChange={setColor} size="sm" />
        <Button size="sm" onClick={() => void save()} disabled={!text.trim()} data-testid="notes-quick-add">
          <Check className="h-4 w-4" /> Save note
        </Button>
      </div>
    </div>
  );
}

function NoteCard({ note, onOpen, now }: { note: Note; onOpen: () => void; now: number }) {
  const reduce = useReducedMotion();
  const update = (p: Partial<Note>) => void putNote({ ...note, ...p, updatedAt: Date.now() });
  const trashed = note.state === "trashed";
  const openItems = note.checklist.filter((c) => !c.done).length;
  return (
    <motion.article
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
      className="group relative mb-4 cursor-pointer break-inside-avoid rounded-[24px] border border-black/5 p-4 shadow-[0_8px_24px_-18px_rgb(0_0_0/0.4)] transition-shadow hover:shadow-[0_14px_34px_-18px_rgb(0_0_0/0.45)] dark:border-white/5"
      style={{ background: NOTE_COLOR_VAR[note.color] }}
      onClick={trashed ? undefined : onOpen}
      onKeyDown={(e) => !trashed && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && (e.preventDefault(), onOpen())}
      tabIndex={trashed ? -1 : 0}
      aria-label={note.title || "Note"}
    >
      {note.pinned && <Pin className="absolute end-3 top-3 h-4 w-4 fill-current text-accent" aria-label="Pinned" />}
      {note.title && <h3 className="pe-6 text-[16px] font-bold leading-snug tracking-tight text-p-ink">{note.title}</h3>}
      {note.body.trim() && (
        <MarkdownView source={note.body} clamp className={cn("text-p-ink/85", note.title && "mt-1.5")} onToggleTask={trashed ? undefined : (line) => update({ body: toggleTaskLine(note.body, line) })} />
      )}
      {note.checklist.length > 0 && (
        <ul className="mt-2 space-y-1">
          {note.checklist.slice(0, 6).map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={trashed}
                onClick={(e) => {
                  e.stopPropagation();
                  haptic("tick");
                  update({ checklist: note.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) });
                }}
                className="flex items-start gap-2 text-start text-[14px] text-p-ink/85"
              >
                <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border", c.done ? "border-accent bg-accent text-accent-ink" : "border-ink-3")}>{c.done && <Check className="h-3 w-3" />}</span>
                <span className={cn(c.done && "text-ink-3 line-through")}>{c.text}</span>
              </button>
            </li>
          ))}
          {note.checklist.length > 6 && <li className="text-xs text-ink-2">+{note.checklist.length - 6} more · {openItems} open</li>}
        </ul>
      )}
      {!note.title && !note.body.trim() && !note.checklist.length && <p className="text-ink-3">Empty note</p>}
      {note.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {note.tags.map((t) => (
            <span key={t} className="rounded-full bg-black/5 px-2 py-0.5 text-[11px] font-semibold text-p-ink/80 dark:bg-white/10">
              #{t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        {trashed ? (
          <>
            <span className="me-auto text-xs text-ink-2">Deletes in {daysLeftInTrash(note, now)} days</span>
            <IconAction label="Restore" onClick={() => update({ state: "active", trashedAt: null })}>
              <RotateCcw className="h-4 w-4" />
            </IconAction>
            <IconAction
              label="Delete forever"
              danger
              onClick={() => {
                if (confirm("Delete this note forever? This can't be undone.")) void deleteNote(note.id);
              }}
            >
              <Trash2 className="h-4 w-4" />
            </IconAction>
          </>
        ) : (
          <>
            <IconAction label={note.pinned ? "Unpin" : "Pin"} onClick={() => update({ pinned: !note.pinned })}>
              <Pin className={cn("h-4 w-4", note.pinned && "fill-current")} />
            </IconAction>
            {note.state === "archived" ? (
              <IconAction label="Unarchive" onClick={() => update({ state: "active" })}>
                <ArchiveRestore className="h-4 w-4" />
              </IconAction>
            ) : (
              <IconAction
                label="Archive"
                onClick={() => {
                  update({ state: "archived", pinned: false });
                  toast("Archived 📦", { action: { label: "Undo", onClick: () => void putNote({ ...note, updatedAt: Date.now() }) } });
                }}
              >
                <Archive className="h-4 w-4" />
              </IconAction>
            )}
            <IconAction
              label="Move to trash"
              danger
              onClick={() => {
                update({ state: "trashed", trashedAt: Date.now(), pinned: false });
                toast("Moved to trash 🗑️", { description: "Kept for 30 days.", action: { label: "Undo", onClick: () => void putNote({ ...note, updatedAt: Date.now() }) } });
              }}
            >
              <Trash2 className="h-4 w-4" />
            </IconAction>
          </>
        )}
      </div>
    </motion.article>
  );
}

function IconAction({ label, onClick, children, danger }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        haptic("tick");
        onClick();
      }}
      className={cn("grid h-8 w-8 place-items-center rounded-full text-ink-2 hover:bg-black/5 dark:hover:bg-white/10", danger ? "hover:text-danger" : "hover:text-ink")}
    >
      {children}
    </button>
  );
}

type Shelf = "active" | "archived" | "trashed";

export function NotesBoard({ notes }: { notes: Note[] }) {
  const [shelf, setShelf] = useState<Shelf>("active");
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<Note | null>(null);
  const [now] = useState(() => Date.now());

  const tags = useMemo(() => allTags(notes), [notes]);
  const shown = useMemo(() => filterNotes(notes, { state: shelf, query, tag }), [notes, shelf, query, tag]);
  const counts = useMemo(() => ({ archived: notes.filter((n) => n.state === "archived").length, trashed: notes.filter((n) => n.state === "trashed").length }), [notes]);

  return (
    <div className="space-y-5">
      {shelf === "active" && <QuickAdd />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes"
            aria-label="Search notes"
            type="search"
            className="h-11 w-full rounded-full border border-line bg-surface ps-10 pe-4 text-[15px] text-ink outline-none placeholder:text-ink-3 focus:border-accent focus:ring-4 focus:ring-accent/15"
          />
        </label>
        <Segmented
          ariaLabel="Which notes"
          value={shelf}
          onChange={setShelf}
          options={[
            { value: "active", label: "Notes", icon: <StickyNote className="h-4 w-4" /> },
            { value: "archived", label: `Archive${counts.archived ? ` · ${counts.archived}` : ""}`, icon: <Archive className="h-4 w-4" /> },
            { value: "trashed", label: `Trash${counts.trashed ? ` · ${counts.trashed}` : ""}`, icon: <Trash2 className="h-4 w-4" /> },
          ]}
        />
      </div>

      {tags.length > 0 && shelf !== "trashed" && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="toolbar" aria-label="Filter by tag">
          {tags.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tag === t}
              onClick={() => setTag(tag === t ? null : t)}
              className={cn("inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-sm font-semibold transition-colors", tag === t ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface text-ink-2 hover:text-ink")}
            >
              <Hash className="h-3.5 w-3.5" />
              {t}
            </button>
          ))}
        </div>
      )}

      {shelf === "trashed" && counts.trashed > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-[20px] bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <span>Notes in the trash are deleted for good after 30 days.</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              if (confirm(`Delete ${counts.trashed} note${counts.trashed === 1 ? "" : "s"} forever? This can't be undone.`)) void emptyTrash(notes.filter((n) => n.state === "trashed").map((n) => n.id));
            }}
          >
            Empty trash
          </Button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="grid place-items-center rounded-[28px] border border-dashed border-line px-6 py-14 text-center">
          <Emoji3D name={shelf === "trashed" ? "sparkles" : "notepad"} size={72} motion="bob" />
          <p className="mt-3 text-lg font-bold text-ink">{query || tag ? "No notes match" : shelf === "active" ? "Your notes live here" : shelf === "archived" ? "Nothing archived" : "Trash is empty"}</p>
          <p className="mt-1 max-w-sm text-sm text-ink-2">{shelf === "active" && !query && !tag ? "Write one above, or press Ctrl/⌘ K anywhere on Deftly and choose “Quick note”." : "Try a different search or tag."}</p>
        </div>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          <AnimatePresence initial={false}>
            {shown.map((n) => (
              <NoteCard key={n.id} note={n} now={now} onOpen={() => setEditing(n)} />
            ))}
          </AnimatePresence>
        </div>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Edit note" style={editing ? { background: NOTE_COLOR_VAR[editing.color] } : undefined}>
        {editing && (
          <NoteEditor
            key={editing.id}
            note={editing}
            onClose={() => setEditing(null)}
            onSave={(n) => {
              void putNote(n);
              if (n.state === "trashed" && editing.state !== "trashed") toast("Moved to trash 🗑️", { description: "Kept for 30 days.", action: { label: "Undo", onClick: () => void putNote({ ...editing, updatedAt: Date.now() }) } });
            }}
          />
        )}
      </Sheet>
    </div>
  );
}
