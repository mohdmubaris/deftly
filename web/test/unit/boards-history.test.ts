import { describe, expect, it } from "vitest";
import { noHistory, record, travel, type History } from "@/lib/boards/history";
import { boardSchema, cloneItems, describe as words, inkOn, itemsIn, look, mergeBoards, moveInto, newBoard, newItem, newLine, withContent, withFolders, type Board, type Content } from "@/lib/boards/model";

const start = () => newBoard("home", "Work", { items: [newItem("note", 100, 100, 1, { text: "a" }, 1), newItem("note", 500, 100, 2, { text: "b" }, 1)], lines: [] }, 1);
/** Plays a change the way the canvas does. */
function play(b: Board, h: History, c: Partial<Content>, now: number, key = "") {
  const next = withContent(b, { items: c.items ?? b.items, lines: c.lines ?? b.lines }, now);
  return { b: next, h: record(h, b, next, key, now) };
}
const text = (b: Board) => b.items.map((i) => i.text).sort().join();

describe("undo and redo", () => {
  it("covers adding, editing, deleting, connecting and renaming", () => {
    let s = { b: start(), h: noHistory };
    const seen = [s.b];
    const go = (c: Partial<Content>) => seen.push((s = play(s.b, s.h, c, seen.length * 2000)).b);
    go({ items: [...s.b.items, newItem("shape", 0, 0, 3)] });
    go({ items: s.b.items.map((i, n) => (n ? i : { ...i, st: { px: 40, ink: "#ffffff" } })) });
    go({ items: s.b.items.map((i, n) => (n ? i : { ...i, tags: [{ t: "Urgent", c: "red" as const }], x: 9 })) });
    go({ lines: [newLine(s.b.items[0].id, s.b.items[1].id)] });
    go({ items: s.b.items.slice(1), lines: [] });
    const named = { ...s.b, name: "New name", u: 99_000 };
    s = { b: named, h: record(s.h, s.b, named, "name", 99_000) };
    seen.push(named);
    const plain = (b: Board) => JSON.stringify({ n: b.name, i: b.items.map(({ u: _, ...i }) => i).sort((x, y) => x.id.localeCompare(y.id)), l: b.lines.map((l) => l.id) }, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));
    for (let n = seen.length - 2; n >= 0; n--) {
      const t = travel(s.b, s.h, "back", 100_000 + (seen.length - n) * 10)!;
      s = { b: t.board, h: t.history };
      expect(plain(s.b)).toBe(plain(seen[n]));
    }
    expect(travel(s.b, s.h, "back")).toBeNull();
    for (let n = 1; n < seen.length; n++) {
      const t = travel(s.b, s.h, "next", 200_000 + n * 10)!;
      s = { b: t.board, h: t.history };
      expect(plain(s.b)).toBe(plain(seen[n]));
    }
    expect(travel(s.b, s.h, "next")).toBeNull();
  });
  it("makes one step from quick typing and a new one after a pause", () => {
    let s = { b: start(), h: noHistory };
    for (const [t, now] of [["h", 100], ["he", 300], ["hey", 600], ["hey!", 5000]] as const) s = play(s.b, s.h, { items: s.b.items.map((i, n) => (n ? i : { ...i, text: t })) }, now, "k");
    expect(s.h.back).toHaveLength(2);
    expect(text(travel(s.b, s.h, "back", 9000)!.board)).toBe("b,hey");
  });
  it("never undoes what someone else did", () => {
    const first = start();
    const [a, b] = first.items;
    const mine = play(first, noHistory, { items: [{ ...a, x: 0 }, b] }, 100);
    const theirs = withContent(first, { items: [{ ...a, text: "theirs" }, b, newItem("note", 0, 0, 5, { text: "new" }, 150)], lines: [] }, 200);
    // Their newer version of the same card arrives, with my move in it
    const now = mergeBoards(mine.b, { ...theirs, items: theirs.items.map((i) => (i.id === a.id ? { ...i, x: 0 } : i)) });
    const back = travel(now, mine.h, "back", 300)!.board;
    expect(back.items.find((i) => i.id === a.id)).toMatchObject({ text: "theirs", x: a.x });
    expect(text(back)).toBe("b,new,theirs");
  });
  it("still wins when the other person's clock is ahead", () => {
    const b = start();
    const ahead = withContent(b, { items: b.items.map((i) => ({ ...i, text: "ahead" })), lines: [] }, 9_000_000);
    const mine = withContent(ahead, { items: ahead.items.map((i) => ({ ...i, text: "mine" })), lines: [] }, 50);
    expect(text(mergeBoards(ahead, mine))).toBe("mine,mine");
    const gone = withContent(ahead, { items: [], lines: [] }, 50);
    expect(mergeBoards(ahead, gone).items).toHaveLength(0);
    expect(mergeBoards(gone, withContent(gone, { items: b.items, lines: [] }, 60)).items).toHaveLength(2);
  });
});

describe("folders and styles", () => {
  it("moves cards in and out, copies and removes a folder with everything in it", () => {
    const f = newItem("folder", 0, 0, 1, { text: "Photos" }, 1);
    const inner = newItem("folder", 0, 0, 2, { in: f.id }, 1);
    const [a, b] = [newItem("note", 0, 0, 3, { text: "a" }, 1), newItem("note", 300, 0, 4, { text: "b", in: inner.id }, 1)];
    const items = moveInto([f, inner, a, b], new Set([a.id]), f.id);
    expect(itemsIn(items, undefined).map((i) => i.id)).toEqual([f.id]);
    expect(itemsIn(items, f.id).map((i) => i.id).sort()).toEqual([inner.id, a.id].sort());
    expect(withFolders(items, new Set([f.id])).size).toBe(4);
    expect(moveInto(items, new Set([f.id]), inner.id)).toBe(items); // not into itself
    const copy = cloneItems({ items, lines: [] }, new Set([f.id]), 32, 32, 9);
    expect(copy.items).toHaveLength(4);
    expect(itemsIn([...items, ...copy.items], copy.items.find((i) => !i.in)!.id)).toHaveLength(2);
    expect(itemsIn(items.filter((i) => i.id !== inner.id), undefined).map((i) => i.text)).toContain("b"); // its folder is gone
  });
  it("keeps old boards looking the same and picks readable text", () => {
    expect(look(newItem("note", 0, 0, 1, { size: 3, bold: true, align: "center" }))).toMatchObject({ px: 30, wt: 600, al: "center" });
    expect(look(newItem("note", 0, 0, 1, { size: 3, st: { px: 12 } })).px).toBe(12);
    expect([inkOn("#1c1a17"), inkOn("#ffd84d")]).toEqual(["#ffffff", "#1c1a17"]);
  });
  it("accepts the new parts and refuses unsafe ones", () => {
    const at = (x: object) => boardSchema.safeParse(newBoard("home", "x", { items: [newItem("shape", 0, 0, 1, x)], lines: [] })).success;
    expect(at({ shape: "star", st: { fill: "#ff0000", px: 20 }, tags: [{ t: "Paid", c: "green" }], memos: [{ id: "m1", t: "hi", by: "Sam", at: 1 }], files: [{ id: "f1", name: "a.pdf", type: "", size: 1, d: "1AbCdEfGhIjK" }] })).toBe(true);
    expect(at({ st: { fill: "url(https://x.test)" } })).toBe(false);
    expect(at({ files: [{ id: "f1", name: "a", type: "", size: 1, d: "../../x" }] })).toBe(false);
  });
  it("tells the AI about tags, attachments and small notes", () => {
    const t = words([newItem("note", 0, 0, 1, { text: "Offer", tags: [{ t: "Urgent", c: "red" }], files: [{ id: "f", name: "offer.pdf", type: "", size: 1 }], memos: [{ id: "m", t: "Ask Lina", by: "Sam", at: 1 }] })]);
    for (const w of ["Offer", "Urgent", "offer.pdf", "Ask Lina"]) expect(t).toContain(w);
  });
});
