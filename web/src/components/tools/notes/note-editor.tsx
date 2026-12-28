"use client";
import { Archive, ArchiveRestore, Check, Eye, ListChecks, Pencil, Pin, PinOff, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { haptic } from "@/lib/client/haptics";
import { newNotesId, putNote } from "@/lib/client/notes-db";
import { cn } from "@/lib/utils/cn";
import { MarkdownView } from "./markdown-view";
import { toggleTaskLine } from "./markdown-lite";
import { NOTE_COLOR_VAR, NOTE_COLORS, parseTags, type Note, type NoteColor } from "./notes-model";

export function ColorDots({ value, onChange, size = "md" }: { value: NoteColor; onChange: (c: NoteColor) => void; size?: "sm" | "md" }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Note colour">
      {NOTE_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          title={c}
          onClick={() => {
            haptic("tick");
            onChange(c);
          }}
          className={cn("grid place-items-center rounded-full border border-black/10 transition-transform hover:scale-110 dark:border-white/15", size === "sm" ? "h-6 w-6" : "h-8 w-8", value === c && "ring-2 ring-accent ring-offset-2 ring-offset-surface")}
          style={{ background: NOTE_COLOR_VAR[c] }}
        >
          {value === c && <Check className="h-3.5 w-3.5 text-ink" />}
        </button>
      ))}
    </div>
  );
}

/** Full note editor (inside a Sheet). Works on a draft and hands it back on save. */
export function NoteEditor({ note, onSave, onClose }: { note: Note; onSave: (n: Note) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(note);
  const [tagText, setTagText] = useState(note.tags.map((t) => `#${t}`).join(" "));
  const [preview, setPreview] = useState(Boolean(note.body) && /[*_`#[\]-]/.test(note.body));
  const [newItem, setNewItem] = useState("");
  const set = (p: Partial<Note>) => setDraft((d) => ({ ...d, ...p }));

  // Autosave: closing the sheet any way (Escape, backdrop, ✕) never loses edits.
  const latest = useRef({ draft, tagText, committed: false });
  useEffect(() => {
    latest.current = { ...latest.current, draft, tagText };
  }, [draft, tagText]);
  useEffect(
    () => () => {
      const { draft: d, tagText: t, committed } = latest.current;
      if (committed) return;
      const tags = parseTags(t);
      const changed = JSON.stringify({ ...d, tags }) !== JSON.stringify(note);
      if (changed) void putNote({ ...d, tags, updatedAt: Date.now() });
    },
    [note],
  );

  const commit = (extra: Partial<Note> = {}) => {
    latest.current.committed = true;
    const next = { ...draft, tags: parseTags(tagText), ...extra, updatedAt: Date.now() };
    onSave(next);
    onClose();
  };
  const addItem = () => {
    const text = newItem.trim();
    if (!text) return;
    set({ checklist: [...draft.checklist, { id: newNotesId(), text, done: false }] });
    setNewItem("");
  };

  return (
    <div className="space-y-4 rounded-[16px] p-1">
      <div className="flex items-center gap-2 pe-10">
        <Input data-autofocus value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder="Title" aria-label="Title" className="border-transparent bg-white/50 text-lg font-semibold dark:bg-black/20" maxLength={300} />
        <button type="button" onClick={() => set({ pinned: !draft.pinned })} aria-label={draft.pinned ? "Unpin" : "Pin"} aria-pressed={draft.pinned} className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10", draft.pinned ? "text-accent" : "text-ink-2")}>
          {draft.pinned ? <Pin className="h-5 w-5 fill-current" /> : <PinOff className="h-5 w-5" />}
        </button>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs text-ink-2">**bold**, *italic*, - lists, - [ ] tasks, [links](https://…)</span>
          <button type="button" onClick={() => setPreview((p) => !p)} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-ink-2 hover:bg-black/5 dark:hover:bg-white/10">
            {preview ? <Pencil className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {preview ? "Edit" : "Preview"}
          </button>
        </div>
        {preview ? (
          <div className="min-h-32 rounded-[10px] bg-white/50 p-3.5 dark:bg-black/20" onDoubleClick={() => setPreview(false)}>
            {draft.body.trim() ? <MarkdownView source={draft.body} onToggleTask={(line) => set({ body: toggleTaskLine(draft.body, line) })} /> : <p className="text-ink-3">Nothing here yet.</p>}
          </div>
        ) : (
          <Textarea value={draft.body} onChange={(e) => set({ body: e.target.value })} placeholder="Write anything…" aria-label="Note" className="min-h-40 border-transparent bg-white/50 dark:bg-black/20" maxLength={50_000} />
        )}
      </div>

      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <ListChecks className="h-4 w-4" /> Checklist
        </p>
        {draft.checklist.map((c, i) => (
          <div key={c.id} className="group flex items-center gap-2">
            <button
              type="button"
              aria-label={c.done ? "Mark not done" : "Mark done"}
              onClick={() => {
                haptic("tick");
                set({ checklist: draft.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) });
              }}
              className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md border", c.done ? "border-accent bg-accent text-accent-ink" : "border-ink-3")}
            >
              {c.done && <Check className="h-3.5 w-3.5" />}
            </button>
            <input
              value={c.text}
              onChange={(e) => set({ checklist: draft.checklist.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
              className={cn("min-w-0 flex-1 bg-transparent py-1 text-[15px] text-ink outline-none", c.done && "text-ink-3 line-through")}
              aria-label="Checklist item"
              maxLength={500}
            />
            <button type="button" aria-label="Remove item" onClick={() => set({ checklist: draft.checklist.filter((_, j) => j !== i) })} className="rounded-full p-1 text-ink-3 opacity-60 hover:text-danger group-hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <Plus className="h-5 w-5 shrink-0 text-ink-3" />
          <input
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addItem();
              }
            }}
            onBlur={addItem}
            placeholder="Add an item"
            aria-label="New checklist item"
            className="min-w-0 flex-1 bg-transparent py-1 text-[15px] text-ink outline-none placeholder:text-ink-3"
            maxLength={500}
          />
        </div>
      </div>

      <Input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="#tags, separated by spaces" aria-label="Tags" className="border-transparent bg-white/50 dark:bg-black/20" />
      <ColorDots value={draft.color} onChange={(color) => set({ color })} />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-4 dark:border-white/10">
        <div className="flex gap-1">
          {draft.state === "archived" ? (
            <Button variant="ghost" size="sm" onClick={() => commit({ state: "active" })}>
              <ArchiveRestore className="h-4 w-4" /> Unarchive
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => commit({ state: "archived", pinned: false })}>
              <Archive className="h-4 w-4" /> Archive
            </Button>
          )}
          <Button variant="ghost" size="sm" className="hover:text-danger" onClick={() => commit({ state: "trashed", trashedAt: Date.now(), pinned: false })}>
            <Trash2 className="h-4 w-4" /> Trash
          </Button>
        </div>
        <Button size="sm" onClick={() => commit()}>
          <Check className="h-4 w-4" /> Done
        </Button>
      </div>
    </div>
  );
}
