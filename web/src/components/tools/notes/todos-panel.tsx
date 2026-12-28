"use client";
import { Bell, BellOff, CalendarCheck, CalendarClock, CalendarDays, Check, CircleCheck, ChevronDown, GripVertical, ListPlus, ListTodo, Pencil, Plus, Trash2, X } from "lucide-react";
import { AnimatePresence, motion, Reorder, useDragControls, useReducedMotion } from "motion/react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { haptic } from "@/lib/client/haptics";
import { clearDone, deleteList, deleteTodo, newNotesId, putList, putTodo, putTodos, setRemindersWanted } from "@/lib/client/notes-db";
import { cn } from "@/lib/utils/cn";
import { EmptyState } from "./empty-state";
import { DEFAULT_LIST_ID, makeTodo, PRIORITIES, reorder, todayStats, todoView, type Priority, type Todo, type TodoList, type TodoView } from "./notes-model";
import { notifyState, requestNotify } from "./notify";
import { fromLocalInput, toLocalInput } from "./reminder-math";
import { dueLabel, isLate, whenLabel } from "./todo-format";
import { unlockAudio } from "./tones";

const PRIORITY_STYLE: Record<Priority, { ring: string; label: string; dot: string }> = {
  high: { ring: "border-accent", label: "High", dot: "bg-accent" },
  medium: { ring: "border-ink-2", label: "Medium", dot: "bg-ink-2" },
  low: { ring: "border-ink-3", label: "Low", dot: "bg-ink-3" },
  none: { ring: "border-ink-3", label: "None", dot: "bg-ink-3" },
};

const VIEW_EMPTY: Record<TodoView, { icon: typeof ListTodo; title: string; text: string }> = {
  today: { icon: CalendarCheck, title: "Nothing due today", text: "Add something below. Overdue to-dos show up here too" },
  upcoming: { icon: CalendarClock, title: "Nothing coming up", text: "To-dos with a future due date appear here" },
  all: { icon: ListTodo, title: "No to-dos yet", text: "Add your first one above, or use Voice to to-do" },
  done: { icon: CircleCheck, title: "Nothing done yet", text: "Completed to-dos land here" },
};

/** Current time (kept out of render paths; used in event handlers). */
const stamp = () => Date.now();

const todayIso = (offsetDays = 0) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays, 9, 0).toISOString();
};

export function TodosPanel({ todos, lists, now, initialView = "today" }: { todos: Todo[]; lists: TodoList[]; now: Date; initialView?: TodoView }) {
  const [view, setView] = useState<TodoView>(initialView);
  const [listId, setListId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const visible = useMemo(() => todoView(todos, view, now, listId), [todos, view, now, listId]);
  const counts = useMemo(
    () => ({
      today: todoView(todos, "today", now, listId).length,
      upcoming: todoView(todos, "upcoming", now, listId).length,
      all: todoView(todos, "all", now, listId).length,
      done: todoView(todos, "done", now, listId).length,
    }),
    [todos, now, listId],
  );
  const listName = (id: string) => lists.find((l) => l.id === id);

  const toggle = async (t: Todo) => {
    unlockAudio();
    const done = !t.done;
    haptic(done ? "success" : "tick");
    const before = todayStats(todos, now).open;
    await putTodo({ ...t, done, doneAt: done ? stamp() : null, updatedAt: stamp() });
    if (done) {
      const after = todayStats(
        todos.map((x) => (x.id === t.id ? { ...x, done: true, doneAt: stamp() } : x)),
        now,
      ).open;
      if (before > 0 && after === 0) {
        haptic("heavy");
        toast.success("All done for today", { description: "That's everything on today's list" });
      } else {
        toast("Done", { description: t.title, action: { label: "Undo", onClick: () => void putTodo({ ...t, updatedAt: stamp() }) } });
      }
    }
  };

  const addList = async () => {
    const name = prompt("Name your new list", "")?.trim();
    if (!name) return;
    const l: TodoList = { id: newNotesId(), name: name.slice(0, 60), emoji: "", order: stamp(), createdAt: stamp(), updatedAt: stamp() };
    await putList(l);
    setListId(l.id);
    haptic("success");
  };

  const reduce = useReducedMotion();
  const canDrag = view === "all";

  return (
    <div className="space-y-5">
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto" role="toolbar" aria-label="Lists">
        <ListChip active={listId === null} onClick={() => setListId(null)}>
          All lists
        </ListChip>
        {lists.map((l) => (
          <ListChip key={l.id} active={listId === l.id} onClick={() => setListId(l.id)}>
            {l.name}
          </ListChip>
        ))}
        <button type="button" onClick={() => void addList()} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-dashed border-line px-3 text-sm font-semibold text-ink-2 hover:text-ink">
          <ListPlus className="h-4 w-4" /> New list
        </button>
        {listId && listId !== DEFAULT_LIST_ID && (
          <>
            <button
              type="button"
              aria-label="Rename list"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-ink"
              onClick={() => {
                const l = listName(listId);
                const name = l && prompt("Rename list", l.name)?.trim();
                if (l && name) void putList({ ...l, name: name.slice(0, 60), updatedAt: stamp() });
              }}
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Delete list"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-danger"
              onClick={() => {
                if (confirm("Delete this list? Its to-dos move to “My to-dos”.")) {
                  void deleteList(listId, todos);
                  setListId(null);
                }
              }}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      <AddTodo listId={listId ?? DEFAULT_LIST_ID} view={view} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          ariaLabel="To-do view"
          value={view}
          onChange={setView}
          options={[
            { value: "today", label: `Today${counts.today ? ` · ${counts.today}` : ""}` },
            { value: "upcoming", label: `Upcoming${counts.upcoming ? ` · ${counts.upcoming}` : ""}` },
            { value: "all", label: `All${counts.all ? ` · ${counts.all}` : ""}` },
            { value: "done", label: `Done${counts.done ? ` · ${counts.done}` : ""}` },
          ]}
        />
        {view === "done" && counts.done > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (confirm(`Delete ${counts.done} completed to-do${counts.done === 1 ? "" : "s"}? This can't be undone.`)) void clearDone(visible.map((t) => t.id));
            }}
          >
            <Trash2 className="h-4 w-4" /> Clear completed
          </Button>
        )}
        {canDrag && visible.length > 1 && <p className="text-xs text-ink-3">Drag ⋮⋮ to reorder</p>}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={VIEW_EMPTY[view].icon} title={VIEW_EMPTY[view].title}>
          {VIEW_EMPTY[view].text}
        </EmptyState>
      ) : canDrag ? (
        <Reorder.Group
          axis="y"
          values={visible.map((t) => t.id)}
          onReorder={(ids: string[]) => {
            const changes = reorder(ids, visible);
            if (changes.length) {
              const byId = new Map(visible.map((t) => [t.id, t]));
              void putTodos(changes.map((c) => ({ ...byId.get(c.id)!, order: c.order })));
            }
          }}
          className="space-y-2"
        >
          {visible.map((t) => (
            <DraggableRow key={t.id} id={t.id}>
              {(handle) => <TodoRow todo={t} now={now} open={openId === t.id} onOpen={() => setOpenId(openId === t.id ? null : t.id)} onToggle={() => void toggle(t)} lists={lists} showList={!listId} handle={handle} />}
            </DraggableRow>
          ))}
        </Reorder.Group>
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {visible.map((t) => (
              <motion.li key={t.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: reduce ? 0 : 24 }}>
                <TodoRow todo={t} now={now} open={openId === t.id} onOpen={() => setOpenId(openId === t.id ? null : t.id)} onToggle={() => void toggle(t)} lists={lists} showList={!listId} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

function DraggableRow({ id, children }: { id: string; children: (handle: ReactNode) => ReactNode }) {
  const controls = useDragControls();
  const handle = (
    <button
      type="button"
      aria-label="Drag to reorder"
      className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center text-ink-3 active:cursor-grabbing"
      onPointerDown={(e) => {
        haptic("tick");
        controls.start(e);
      }}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
  return (
    <Reorder.Item value={id} dragListener={false} dragControls={controls} className="list-none" whileDrag={{ scale: 1.02, boxShadow: "0 18px 40px -20px rgb(0 0 0 / 0.45)" }}>
      {children(handle)}
    </Reorder.Item>
  );
}

function ListChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        haptic("tick");
        onClick();
      }}
      className={cn("inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm font-semibold transition-colors", active ? "border-transparent bg-ink text-paper" : "border-line bg-surface text-ink-2 hover:text-ink")}
    >
      {children}
    </button>
  );
}

function AddTodo({ listId, view }: { listId: string; view: TodoView }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [priority, setPriority] = useState<Priority>("none");
  const add = async () => {
    const text = title.trim();
    if (!text) return;
    unlockAudio();
    const now = stamp();
    // Sensible default: adding from "Today" makes it due today; from "Upcoming", tomorrow.
    const dueIso = due ? fromLocalInput(due) : view === "today" ? todayIso(0) : view === "upcoming" ? todayIso(1) : null;
    const allDay = due ? !due.includes("T") : Boolean(dueIso);
    await putTodo(makeTodo(newNotesId(), now, { title: text.slice(0, 300), listId, due: dueIso, allDay, priority, order: now }));
    haptic("success");
    setTitle("");
    setDue("");
    setPriority("none");
  };
  return (
    <form
      className="flex flex-col gap-2 rounded-[16px] border border-line bg-surface p-2 shadow-sm sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 ps-2">
        <Plus className="h-5 w-5 shrink-0 text-accent" />
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a to-do…" aria-label="New to-do" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-3" maxLength={300} data-testid="todo-input" />
      </div>
      <div className="flex items-center gap-2">
        <label className="relative">
          <span className="sr-only">Due date</span>
          <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="h-10 rounded-full border border-line bg-surface-2 px-3 text-sm text-ink outline-none focus:border-accent" aria-label="Due date and time" />
        </label>
        <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} aria-label="Priority" className="h-10 w-28 rounded-full bg-surface-2 text-sm">
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p === "none" ? "Priority" : PRIORITY_STYLE[p].label}
            </option>
          ))}
        </Select>
        <Button type="submit" size="sm" className="h-10" disabled={!title.trim()}>
          Add
        </Button>
      </div>
    </form>
  );
}

function TodoRow({ todo: t, now, open, onOpen, onToggle, lists, showList, handle }: { todo: Todo; now: Date; open: boolean; onOpen: () => void; onToggle: () => void; lists: TodoList[]; showList: boolean; handle?: ReactNode }) {
  const late = isLate(t, now);
  const due = dueLabel(t, now);
  const list = lists.find((l) => l.id === t.listId);
  const subDone = t.subtasks.filter((s) => s.done).length;
  return (
    <div className={cn("rounded-[16px] border border-line bg-surface transition-shadow", open && "shadow-[0_16px_40px_-24px_rgb(0_0_0/0.45)]")}>
      <div className="flex items-center gap-2 p-2.5 ps-3">
        {handle}
        <button
          type="button"
          role="checkbox"
          aria-checked={t.done}
          aria-label={t.done ? `Mark “${t.title}” not done` : `Complete “${t.title}”`}
          onClick={onToggle}
          className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition-colors", t.done ? "border-accent bg-accent text-accent-ink" : PRIORITY_STYLE[t.priority].ring, "hover:bg-accent/10")}
        >
          {t.done && <Check className="h-4 w-4" strokeWidth={3} />}
        </button>
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-start" aria-expanded={open}>
          <span className={cn("block truncate text-[15px] font-medium text-ink", t.done && "text-ink-3 line-through")}>{t.title}</span>
          {(due || t.remindAt || t.subtasks.length > 0 || (showList && list) || t.notes) && (
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-2">
              {due && (
                <span className={cn("inline-flex items-center gap-1", late && "font-semibold text-danger")}>
                  <CalendarDays className="h-3.5 w-3.5" />
                  {due}
                </span>
              )}
              {t.remindAt && !t.done && (
                <span className="inline-flex items-center gap-1">
                  <Bell className="h-3.5 w-3.5" />
                  {whenLabel(t.remindAt, false, now)}
                </span>
              )}
              {t.subtasks.length > 0 && (
                <span>
                  {subDone}/{t.subtasks.length} steps
                </span>
              )}
              {showList && list && (
                <span>
                  {list.name}
                </span>
              )}
              {t.notes && <span className="max-w-[16rem] truncate">{t.notes}</span>}
            </span>
          )}
        </button>
        {t.priority !== "none" && <span className={cn("h-2 w-2 shrink-0 rounded-full", PRIORITY_STYLE[t.priority].dot)} title={`${PRIORITY_STYLE[t.priority].label} priority`} />}
        <button type="button" onClick={onOpen} aria-label={open ? "Close details" : "Edit details"} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <TodoDetails key={t.id} todo={t} lists={lists} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TodoDetails({ todo, lists }: { todo: Todo; lists: TodoList[] }) {
  const [sub, setSub] = useState("");
  const [perm, setPerm] = useState(notifyState);
  const save = (p: Partial<Todo>) => void putTodo({ ...todo, ...p, updatedAt: stamp() });

  const setReminder = (iso: string | null) => {
    save({ remindAt: iso, remindedAt: null });
    if (iso) {
      setRemindersWanted(true);
      unlockAudio();
      haptic("tick");
    }
  };

  return (
    <div className="space-y-4 border-t border-line p-4">
      <Input defaultValue={todo.title} onBlur={(e) => e.target.value.trim() && e.target.value !== todo.title && save({ title: e.target.value.trim().slice(0, 300) })} aria-label="Title" maxLength={300} />
      <Textarea defaultValue={todo.notes} onBlur={(e) => e.target.value !== todo.notes && save({ notes: e.target.value.slice(0, 5000) })} placeholder="Notes" aria-label="Notes" className="min-h-20" maxLength={5000} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-ink">Due</p>
          <div className="flex items-center gap-2">
            <input
              type={todo.allDay ? "date" : "datetime-local"}
              value={todo.allDay ? toLocalInput(todo.due).slice(0, 10) : toLocalInput(todo.due)}
              onChange={(e) => save({ due: e.target.value ? fromLocalInput(e.target.value) : null })}
              className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent"
              aria-label="Due"
            />
            <label className="flex items-center gap-1.5 text-sm text-ink-2">
              <input type="checkbox" checked={todo.allDay} onChange={(e) => save({ allDay: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" /> All day
            </label>
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
            <Bell className="h-4 w-4" /> Reminder
          </p>
          <div className="flex items-center gap-2">
            <input type="datetime-local" value={toLocalInput(todo.remindAt)} onChange={(e) => setReminder(e.target.value ? fromLocalInput(e.target.value) : null)} className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-accent" aria-label="Reminder time" />
            {todo.remindAt ? (
              <button type="button" aria-label="Remove reminder" onClick={() => setReminder(null)} className="grid h-10 w-10 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
                <BellOff className="h-4 w-4" />
              </button>
            ) : (
              todo.due &&
              !todo.allDay && (
                <Button size="sm" variant="secondary" onClick={() => setReminder(todo.due)}>
                  At due time
                </Button>
              )
            )}
          </div>
          {todo.remindAt && perm === "default" && (
            <button type="button" className="text-xs font-semibold text-accent underline underline-offset-2" onClick={async () => setPerm(await requestNotify())}>
              Allow notifications so reminders show even in another tab
            </button>
          )}
          {todo.remindAt && perm === "denied" && <p className="text-xs text-ink-3">Notifications are blocked — reminders will play a tone while Deftly is open.</p>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-ink">Priority</p>
          <div className="flex gap-1.5">
            {(["none", "low", "medium", "high"] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={todo.priority === p}
                onClick={() => save({ priority: p })}
                className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold", todo.priority === p ? "border-ink bg-ink text-paper" : "border-line text-ink-2 hover:text-ink")}
              >
                {p !== "none" && <span className={cn("h-2 w-2 rounded-full", PRIORITY_STYLE[p].dot)} />}
                {PRIORITY_STYLE[p].label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-ink">List</p>
          <Select value={todo.listId} onChange={(e) => save({ listId: e.target.value })} aria-label="List">
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium text-ink">Steps</p>
        {todo.subtasks.map((s, i) => (
          <div key={s.id} className="group flex items-center gap-2">
            <button
              type="button"
              aria-label={s.done ? "Mark step not done" : "Complete step"}
              onClick={() => {
                haptic("tick");
                save({ subtasks: todo.subtasks.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) });
              }}
              className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", s.done ? "border-accent bg-accent text-accent-ink" : "border-ink-3")}
            >
              {s.done && <Check className="h-3 w-3" strokeWidth={3} />}
            </button>
            <span className={cn("flex-1 text-[15px] text-ink", s.done && "text-ink-3 line-through")}>{s.title}</span>
            <button type="button" aria-label="Remove step" onClick={() => save({ subtasks: todo.subtasks.filter((_, j) => j !== i) })} className="rounded-full p-1 text-ink-3 hover:text-danger">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = sub.trim();
            if (!v || todo.subtasks.length >= 50) return;
            save({ subtasks: [...todo.subtasks, { id: newNotesId(), title: v.slice(0, 300), done: false }] });
            setSub("");
          }}
        >
          <Plus className="h-5 w-5 shrink-0 text-ink-3" />
          <input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Add a step" aria-label="New step" className="h-9 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-3" maxLength={300} />
        </form>
      </div>

      <div className="flex justify-end border-t border-line pt-3">
        <Button
          variant="ghost"
          size="sm"
          className="hover:text-danger"
          onClick={() => {
            void deleteTodo(todo.id);
            haptic("heavy");
            toast("To-do deleted", { description: todo.title, action: { label: "Undo", onClick: () => void putTodo(todo) } });
          }}
        >
          <Trash2 className="h-4 w-4" /> Delete
        </Button>
      </div>
    </div>
  );
}
