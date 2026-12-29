import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { importItems, importRequest, importResult, MAX_EXPORT_TEXT } from "@/lib/boards/import";
import { boardSchema, cloneItems, insideGroup, newBoard, newItem } from "@/lib/boards/model";
import { LATE_MS, listReminders, mergeReminders, quickTimes, remindersOf } from "@/lib/boards/reminders";
import { exportText } from "@/lib/client/board-import";

const H = 3_600_000;
const NOW = 1_800_000_000_000;

describe("reminders", () => {
  const todo = newItem("todo", 0, 0, 1, { text: "Launch", checks: [{ id: "a", t: "Call Sam", d: false, r: NOW + H }, { id: "b", t: "Done already", d: true, r: NOW + H }, { id: "c", t: "No reminder", d: false }] }, 5);
  const note = newItem("note", 0, 0, 2, { text: "Renew licence\nby Friday", r: NOW + 2 * H }, 6);
  const board = newBoard("home", "Work", { items: [note, todo], lines: [] }, 1);

  it("lists open tasks and cards, soonest first", () => {
    expect(remindersOf(board)).toMatchObject({ board: board.id, name: "Work", u: 6, items: [{ id: "a", title: "Call Sam" }, { id: note.id, title: "Renew licence" }] });
    expect(remindersOf({ ...board, deletedAt: 9 }).items).toEqual([]);
    expect(boardSchema.safeParse(board).success).toBe(true);
  });
  it("doesn't copy reminders with a duplicate", () => {
    const c = cloneItems(board, new Set([note.id, todo.id]), 0, 0, 1).items;
    expect(c.some((i) => i.r || i.checks?.some((x) => x.r))).toBe(false);
  });
  it("an old copy on another device can't undo a newer change, and past ones drop out", () => {
    const one = remindersOf(board);
    expect(mergeReminders([one], [{ ...one, u: 2, items: [] }], NOW)).toEqual([one]);
    expect(mergeReminders([one], [{ ...one, u: 7, items: [] }], NOW)).toEqual([]);
    expect(listReminders(mergeReminders([one], [], NOW + H + LATE_MS + 1), NOW).map((r) => r.title)).toEqual(["Renew licence"]);
    const many = Array.from({ length: 6 }, (_, n) => ({ board: `b${n}`, name: "x", u: n, items: Array.from({ length: 100 }, (_, i) => ({ id: `i${i}`, title: "t", at: NOW + H })) }));
    expect(listReminders(mergeReminders([], many, NOW), NOW)).toHaveLength(500);
  });
  it("offers times that are still ahead", () => {
    for (const d of [new Date(2027, 0, 3, 23, 30), new Date(2027, 0, 4, 8), new Date(2027, 0, 8, 16, 59)]) {
      const q = quickTimes(d);
      expect(q.every((x) => x.at > d.getTime())).toBe(true);
      expect(new Set(q.map((x) => x.at)).size).toBe(q.length);
    }
  });
});

describe("bringing in a board", () => {
  const card = (kind: string, extra: object = {}) => ({ kind, title: "T", ...extra });
  const answer = (groups: object[]) => importResult.parse({ title: "Plan", groups });
  it("lays sections out in rows without overlaps, with every card inside its section", () => {
    const r = answer([
      { name: "To do", color: "red", row: 0, across: 1, cards: [card("todo", { tasks: [{ text: "One", done: true }, { text: "Two", done: false }], text: "Intro" }), card("note", { text: "Long ".repeat(80) })] },
      { name: "Data", color: "teal", row: 0, across: 9, cards: [card("table", { columns: ["A", "B", "C"], rows: [["1"], ["2", "3", "4", "5"]] }), card("note"), card("link", { url: "example.com/x" })] },
      { name: "Later", color: "blue", row: 1, across: 2, cards: [card("note"), card("text"), card("link", { url: "javascript:alert(1)" })] },
    ]);
    const items = importItems(r, 0, 0, 1);
    expect(boardSchema.safeParse(newBoard("home", "Plan", { items, lines: [] })).error).toBeUndefined();
    const groups = items.filter((i) => i.kind === "group");
    expect(groups.map((g) => g.color)).toEqual(["red", "plain", "blue"]);
    expect(groups.map((g) => insideGroup(items, g).length)).toEqual([3, 3, 3]);
    const hit = (a: (typeof items)[0], b: (typeof items)[0]) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (const set of [groups, items.filter((i) => i.kind !== "group")]) for (const a of set) for (const b of set) if (a !== b) expect(hit(a, b)).toBe(false);
    expect(items.find((i) => i.kind === "todo")!.checks!.map((c) => c.d)).toEqual([true, false]);
    expect(items.find((i) => i.kind === "table")!.table!.rows).toEqual([["1", "", ""], ["2", "3", "4"]]);
    expect(items.filter((i) => i.url).map((i) => i.url)).toEqual(["https://example.com/x"]);
  });
  it("takes only pictures and a limited amount of text", () => {
    const image = { type: "image/png", data: "A".repeat(80) };
    expect(importRequest.safeParse({ mode: "same", images: [image], text: "" }).success).toBe(true);
    expect(importRequest.safeParse({ mode: "same", images: Array(5).fill(image) }).success).toBe(false);
    expect(importRequest.safeParse({ mode: "same", images: [{ ...image, type: "image/svg+xml" }] }).success).toBe(false);
    expect(importRequest.safeParse({ mode: "same", images: [], text: "a".repeat(MAX_EXPORT_TEXT + 1) }).success).toBe(false);
  });
  const code = "0123456789abcdef0123456789abcdef";
  it("reads a Notion export, also when it is a zip in a zip, without repeating databases", async () => {
    const inner = zipSync({ [`Work ${code}.md`]: strToU8("- [x] Ship"), [`Work/Tasks ${code}.csv`]: strToU8("Name\nView"), [`Work/Tasks ${code}_all.csv`]: strToU8("Name\nEverything"), "Work/photo.png": strToU8("nope"), "__MACOSX/x.md": strToU8("junk") });
    const { text, cut } = await exportText(new File([zipSync({ "Part-1.zip": inner }) as BlobPart], "export.zip"));
    expect(text).toBe("# Work\n- [x] Ship\n\n# Work/Tasks\nName\nEverything");
    expect(cut).toBe(false);
  });
  it("reads Trello lists, leaving archived cards out, and says when there is nothing", async () => {
    const json = JSON.stringify({ name: "Site", lists: [{ id: "1", name: "Doing" }], cards: [{ idList: "1", name: "Home page", labels: [{ name: "Urgent", color: "red" }], idChecklists: ["k"] }, { idList: "1", name: "Old", closed: true }], checklists: [{ id: "k", name: "x", checkItems: [{ name: "Text", state: "complete" }] }] });
    const { text } = await exportText(new File([json], "board.json"));
    expect(text).toContain("## List: Doing\n### Card: Home page\nLabels: Urgent (red)\n- [x] Text");
    expect(text).not.toContain("Old");
    await expect(exportText(new File(["  "], "a.md"))).rejects.toThrow("nothing to read");
    await expect(exportText(new File(["not a zip"], "a.zip"))).rejects.toThrow("Couldn't open");
  });
});
