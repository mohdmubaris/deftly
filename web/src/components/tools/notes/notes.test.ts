// Reminder maths is local-time based; pin a DST-observing zone before any Date is created.
process.env.TZ = "America/New_York";

import { describe, expect, it } from "vitest";
import { cleanTasks, resolveDue, tasksRequestSchema, tasksResponseSchema, zonedToUtc, MAX_TASKS } from "@/lib/notes-tasks";
import { parseInline, parseMarkdownLite, plainText, safeHref, toggleTaskLine } from "./markdown-lite";
import {
  expiredTrash,
  filterNotes,
  fixOrphans,
  makeBackup,
  makeNote,
  makeTodo,
  mergeRecords,
  parseBackup,
  parseTags,
  splitQuickNote,
  splitIntoTasks,
  reorder,
  todayStats,
  todoView,
  DEFAULT_LIST_ID,
  type TodoList,
} from "./notes-model";
import { dueReminders, missedDaily, nextDailyOccurrence, nextTodoReminder, prevDailyOccurrence, timerDelay, MAX_TIMER_MS } from "./reminder-math";


const DAY = 86_400_000;

describe("reminder scheduling", () => {
  it("finds the next daily occurrence later today or tomorrow", () => {
    const now = new Date(2026, 11, 10, 7, 0); // Thu 7:00
    expect(nextDailyOccurrence({ time: "08:00", days: [] }, now)).toEqual(new Date(2026, 11, 10, 8, 0));
    expect(nextDailyOccurrence({ time: "06:30", days: [] }, now)).toEqual(new Date(2026, 11, 11, 6, 30));
  });

  it("respects weekdays (Mon–Fri) across a weekend", () => {
    const fri = new Date(2026, 11, 11, 9, 0); // Friday after 8:00
    const next = nextDailyOccurrence({ time: "08:00", days: [1, 2, 3, 4, 5] }, fri)!;
    expect(next.getDay()).toBe(1);
    expect(next).toEqual(new Date(2026, 11, 14, 8, 0));
  });

  it("keeps wall-clock time across the spring-forward change", () => {
    const sat = new Date(2026, 2, 7, 9, 0); // Sat 7 Mar 2026, DST starts Sun 8 Mar in New York
    const next = nextDailyOccurrence({ time: "08:00", days: [] }, sat)!;
    expect(next.getDate()).toBe(8);
    expect(next.getHours()).toBe(8);
    // 23 hours later in real time, not 24.
    expect(next.getTime() - new Date(2026, 2, 7, 8, 0).getTime()).toBe(23 * 3_600_000);
  });

  it("moves a time inside the DST gap forward, on the same day", () => {
    const next = nextDailyOccurrence({ time: "02:30", days: [] }, new Date(2026, 2, 8, 0, 0))!;
    expect(next.getDate()).toBe(8);
    expect(next.getHours()).toBe(3);
  });

  it("keeps wall-clock time across the fall-back change", () => {
    const next = nextDailyOccurrence({ time: "08:00", days: [0] }, new Date(2026, 9, 31, 12, 0))!; // Sat 31 Oct → Sun 1 Nov
    expect(next.getDate()).toBe(1);
    expect(next.getHours()).toBe(8);
    expect(next.getTime() - new Date(2026, 9, 31, 8, 0).getTime()).toBe(25 * 3_600_000);
  });

  it("returns null for an invalid time", () => {
    expect(nextDailyOccurrence({ time: "25:00", days: [] }, new Date())).toBeNull();
  });

  it("finds the previous occurrence and missed daily reminders", () => {
    const now = new Date(2026, 11, 10, 9, 0);
    const rule = { enabled: true, time: "08:00", days: [] };
    expect(prevDailyOccurrence(rule, now)).toEqual(new Date(2026, 11, 10, 8, 0));
    expect(missedDaily(rule, null, now)).toEqual(new Date(2026, 11, 10, 8, 0));
    expect(missedDaily(rule, new Date(2026, 11, 10, 8, 0).getTime(), now)).toBeNull();
    expect(missedDaily({ ...rule, enabled: false }, null, now)).toBeNull();
    // Too long ago (more than 12 h) → not shown.
    expect(missedDaily({ ...rule, time: "08:00" }, null, new Date(2026, 11, 10, 21, 0))).toBeNull();
  });

  it("picks due and next to-do reminders", () => {
    const now = Date.UTC(2026, 11, 10, 12);
    const a = makeTodo("a", 0, { title: "past", remindAt: new Date(now - 1000).toISOString() });
    const b = makeTodo("b", 0, { title: "future", remindAt: new Date(now + 60_000).toISOString() });
    const c = makeTodo("c", 0, { title: "shown", remindAt: new Date(now - 1000).toISOString(), remindedAt: now });
    const d = makeTodo("d", 0, { title: "done", remindAt: new Date(now - 1000).toISOString(), done: true });
    expect(dueReminders([a, b, c, d], now).map((t) => t.id)).toEqual(["a"]);
    expect(nextTodoReminder([a, b, c, d], now)?.todo.id).toBe("b");
    expect(timerDelay(now + 10 * DAY, now)).toBe(MAX_TIMER_MS);
    expect(timerDelay(now - 5, now)).toBe(0);
  });
});

describe("notes model", () => {
  it("parses tags", () => {
    expect(parseTags("#Work, home  #work #ideas")).toEqual(["work", "home", "ideas"]);
  });

  it("splits quick notes", () => {
    expect(splitQuickNote("just one line")).toEqual({ title: "", body: "just one line" });
    expect(splitQuickNote("Groceries\n- eggs\n- milk")).toEqual({ title: "Groceries", body: "- eggs\n- milk" });
  });

  it("splits free text into a checklist without AI", () => {
    expect(splitIntoTasks("I need to call mum tomorrow. Pay the bill and then buy eggs!\n- [ ] water plants\n1. water plants")).toEqual([
      "Call mum tomorrow",
      "Pay the bill",
      "Buy eggs",
      "Water plants",
    ]);
    expect(splitIntoTasks("  \n . ")).toEqual([]);
    expect(splitIntoTasks(Array.from({ length: 40 }, (_, i) => `task ${i}`).join("\n"))).toHaveLength(25);
  });

  it("filters, searches and sorts with pinned first", () => {
    const a = makeNote("a", 1, { title: "Alpha", updatedAt: 5 });
    const b = makeNote("b", 1, { body: "beta words", pinned: true, updatedAt: 1, tags: ["x"] });
    const c = makeNote("c", 1, { title: "archived", state: "archived" });
    expect(filterNotes([a, b, c], { state: "active" }).map((n) => n.id)).toEqual(["b", "a"]);
    expect(filterNotes([a, b, c], { state: "active", query: "WORDS" }).map((n) => n.id)).toEqual(["b"]);
    expect(filterNotes([a, b, c], { state: "active", tag: "x" }).map((n) => n.id)).toEqual(["b"]);
  });

  it("purges trash after 30 days", () => {
    const now = 100 * DAY;
    const old = makeNote("old", 0, { state: "trashed", trashedAt: now - 31 * DAY });
    const fresh = makeNote("fresh", 0, { state: "trashed", trashedAt: now - 2 * DAY });
    expect(expiredTrash([old, fresh, makeNote("x", 0)], now).map((n) => n.id)).toEqual(["old"]);
  });

  it("builds to-do views", () => {
    const now = new Date(2026, 11, 10, 12);
    const today = makeTodo("t", 1, { title: "today", due: new Date(2026, 11, 10, 18).toISOString() });
    const overdue = makeTodo("o", 1, { title: "late", due: new Date(2026, 11, 8, 9).toISOString() });
    const later = makeTodo("u", 1, { title: "later", due: new Date(2026, 11, 12, 9).toISOString() });
    const none = makeTodo("n", 1, { title: "none" });
    const done = makeTodo("d", 1, { title: "done", done: true, doneAt: now.getTime() });
    const all = [today, overdue, later, none, done];
    expect(todoView(all, "today", now).map((t) => t.id)).toEqual(["o", "t"]);
    expect(todoView(all, "upcoming", now).map((t) => t.id)).toEqual(["u"]);
    expect(todoView(all, "all", now)).toHaveLength(4);
    expect(todoView(all, "done", now).map((t) => t.id)).toEqual(["d"]);
    expect(todayStats(all, now)).toMatchObject({ open: 2, overdue: 1 });
  });

  it("reorders", () => {
    const a = makeTodo("a", 1, { title: "a", order: 1024 });
    const b = makeTodo("b", 1, { title: "b", order: 2048 });
    expect(reorder(["b", "a"], [a, b])).toEqual([
      { id: "b", order: 1024 },
      { id: "a", order: 2048 },
    ]);
  });
});

describe("backup", () => {
  const list: TodoList = { id: "work", name: "Work", emoji: "💼", order: 1, createdAt: 1, updatedAt: 1 };

  it("round-trips and validates", () => {
    const b = makeBackup({ notes: [makeNote("n", 1)], todos: [makeTodo("t", 1, { title: "x" })], lists: [list] });
    const r = parseBackup(JSON.stringify(b));
    expect(r.ok).toBe(true);
    expect(parseBackup("nope")).toMatchObject({ ok: false });
    expect(parseBackup(JSON.stringify({ ...b, app: "other" }))).toMatchObject({ ok: false, error: expect.stringContaining("isn't a Snapdeft") });
    expect(parseBackup(JSON.stringify({ ...b, notes: [{ id: "x" }] }))).toMatchObject({ ok: false });
  });

  it("merges keeping the newest copy", () => {
    const cur = [makeNote("a", 1, { title: "mine", updatedAt: 10 }), makeNote("b", 1, { title: "old", updatedAt: 1 })];
    const inc = [makeNote("a", 1, { title: "theirs", updatedAt: 5 }), makeNote("b", 1, { title: "new", updatedAt: 9 }), makeNote("c", 1, { updatedAt: 1 })];
    const r = mergeRecords(cur, inc, "merge");
    expect(r).toMatchObject({ added: 1, updated: 1, skipped: 1 });
    expect(r.result.find((n) => n.id === "a")?.title).toBe("mine");
    expect(r.result.find((n) => n.id === "b")?.title).toBe("new");
    expect(mergeRecords(cur, inc, "replace").result).toBe(inc);
  });

  it("moves orphaned to-dos to the default list", () => {
    const t = makeTodo("t", 1, { title: "x", listId: "gone" });
    expect(fixOrphans([t], [list])[0].listId).toBe(DEFAULT_LIST_ID);
  });
});

describe("markdown-lite", () => {
  it("parses inline formatting", () => {
    expect(parseInline("a **b** *c* `d`")).toEqual([
      { t: "text", v: "a " },
      { t: "b", c: [{ t: "text", v: "b" }] },
      { t: "text", v: " " },
      { t: "i", c: [{ t: "text", v: "c" }] },
      { t: "text", v: " " },
      { t: "code", v: "d" },
    ]);
  });

  it("keeps raw HTML as plain text", () => {
    const blocks = parseMarkdownLite('<img src=x onerror="alert(1)"> <script>alert(1)</script>');
    expect(blocks).toEqual([{ t: "p", c: [{ t: "text", v: '<img src=x onerror="alert(1)"> <script>alert(1)</script>' }] }]);
  });

  it("only links safe URLs", () => {
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHref("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("JaVaScRiPt:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,<b>x</b>")).toBeNull();
    expect(safeHref("java\nscript:alert(1)")).toBeNull();
    expect(parseInline("[click](javascript:alert(1))")).toEqual([{ t: "text", v: "click" }]);
    expect(parseInline("[site](https://snapdeft.com)")).toEqual([{ t: "a", href: "https://snapdeft.com/", c: [{ t: "text", v: "site" }] }]);
    expect(parseInline("see https://snapdeft.com/x.")).toEqual([
      { t: "text", v: "see " },
      { t: "a", href: "https://snapdeft.com/x", c: [{ t: "text", v: "https://snapdeft.com/x" }] },
      { t: "text", v: "." },
    ]);
  });

  it("parses lists, headings and tasks, and toggles tasks", () => {
    const src = "# Plan\n- one\n- two\n1. first\n- [ ] buy milk\n- [x] done";
    const b = parseMarkdownLite(src);
    expect(b.map((x) => x.t)).toEqual(["h", "ul", "ol", "task", "task"]);
    expect(toggleTaskLine(src, 4)).toContain("- [x] buy milk");
    expect(toggleTaskLine(src, 5)).toContain("- [ ] done");
    expect(plainText("**Hi** [there](https://x.y)")).toBe("Hi there");
  });

  it("doesn't treat snake_case as italic", () => {
    expect(parseInline("my_file_name")).toEqual([{ t: "text", v: "my_file_name" }]);
  });
});

describe("tasks endpoint schemas", () => {
  it("validates requests", () => {
    expect(tasksRequestSchema.safeParse({ text: "buy milk", timeZone: "Asia/Dubai" }).success).toBe(true);
    expect(tasksRequestSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(tasksRequestSchema.safeParse({ text: "x".repeat(20_001) }).success).toBe(false);
    expect(tasksRequestSchema.safeParse({ text: "x", timeZone: "Mars/Olympus" }).success).toBe(false);
    expect(tasksRequestSchema.safeParse({ text: "x", now: "not a date" }).success).toBe(false);
    expect(tasksRequestSchema.parse({ text: "x" }).timeZone).toBe("UTC");
  });

  it("converts zoned wall time to UTC, including DST edges", () => {
    expect(new Date(zonedToUtc(2026, 12, 10, 9, 0, "Asia/Dubai")).toISOString()).toBe("2026-12-10T05:00:00.000Z");
    expect(new Date(zonedToUtc(2026, 7, 1, 9, 0, "America/New_York")).toISOString()).toBe("2026-07-01T13:00:00.000Z");
    // Spring-forward gap: 02:30 doesn't exist → 03:30 EDT.
    expect(new Date(zonedToUtc(2026, 3, 8, 2, 30, "America/New_York")).toISOString()).toBe("2026-03-08T07:30:00.000Z");
    // Fall-back: 01:30 happens twice → first (EDT).
    expect(new Date(zonedToUtc(2026, 11, 1, 1, 30, "America/New_York")).toISOString()).toBe("2026-11-01T05:30:00.000Z");
  });

  it("resolves due values", () => {
    expect(resolveDue("2026-12-11", "Asia/Dubai")).toEqual({ iso: "2026-12-11T05:00:00.000Z", allDay: true });
    expect(resolveDue("2026-12-11T18:30", "Asia/Dubai")).toEqual({ iso: "2026-12-11T14:30:00.000Z", allDay: false });
    expect(resolveDue("2026-02-30", "UTC")).toBeNull();
    expect(resolveDue("Friday", "UTC")).toBeNull();
    expect(resolveDue(null, "UTC")).toBeNull();
  });

  it("cleans, de-duplicates and caps model output", () => {
    const raw = {
      summaryTitle: "  Errands  ",
      summary: "Some errands.",
      tasks: [
        { title: "Buy  milk", notes: null, due: "2026-12-11", priority: "medium" },
        { title: "buy milk", notes: null, due: null, priority: "low" },
        { title: "", notes: null, due: null, priority: "low" },
        ...Array.from({ length: 40 }, (_, i) => ({ title: `Task ${i}`, notes: "n", due: "bad", priority: "high" })),
      ],
    };
    const r = cleanTasks(raw, "UTC");
    expect(r.tasks).toHaveLength(MAX_TASKS);
    expect(r.tasks[0]).toEqual({ title: "Buy milk", priority: "medium", due: "2026-12-11T09:00:00.000Z", allDay: true });
    expect(r.tasks[1]).toEqual({ title: "Task 0", priority: "high", notes: "n" });
    expect(r.summary.title).toBe("Errands");
    expect(tasksResponseSchema.safeParse(r).success).toBe(true);
    expect(cleanTasks({ nope: 1 }, "UTC")).toEqual({ tasks: [], summary: { title: "", text: "" } });
  });
});
