import { beforeEach, describe, expect, it, vi } from "vitest";
import { newBoard, newItem, withContent, type Board } from "@/lib/boards/model";
import { emailOf, personKey, Room, type Person, type Tree } from "@/lib/client/live";

/** One shared tree in memory that tells everyone about changes straight away. */
function fake() {
  const data = new Map<string, unknown>();
  const subs = new Set<() => void>();
  const under = (p: string) => Object.fromEntries([...data].filter(([k]) => k.startsWith(`${p}/`)).map(([k, v]) => [k.slice(p.length + 1), v]));
  let writes = 0;
  const tree: Tree = {
    get: async (p) => {
      if (data.has(p)) return data.get(p);
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(under(p))) {
        const [a, b] = k.split("/");
        if (b) out[a] = { ...(out[a] as object), [b]: v };
        else out[a] = v;
      }
      return Object.keys(out).length ? out : null;
    },
    update: async (c) => {
      writes++;
      for (const [k, v] of Object.entries(c)) if (v === null) data.delete(k);
      else data.set(k, v);
      subs.forEach((f) => f());
    },
    children(p, on) {
      let old: Record<string, unknown> = {};
      const f = () => {
        const now = under(p);
        const diff: Record<string, unknown> = {};
        for (const k of new Set([...Object.keys(old), ...Object.keys(now)])) if (old[k] !== now[k]) diff[k] = now[k] ?? null;
        old = now;
        if (Object.keys(diff).length) on(diff);
      };
      f();
      subs.add(f);
      return () => void subs.delete(f);
    },
    value(p, on) {
      const f = () => on(data.get(p));
      f();
      subs.add(f);
      return () => void subs.delete(f);
    },
    removeOnLeave: () => undefined,
  };
  return { tree, data, writes: () => writes };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});

async function person(tree: Tree, uid: string, board: Board, edit = true) {
  const p = { board, people: [] as Person[], room: null as unknown as Room };
  p.room = new Room(tree, board.id, { uid, email: null, name: uid }, edit, { board: (m) => ((p.board = m(p.board)), p.room.push(p.board)), people: (x) => (p.people = x), ended: () => undefined, trouble: () => undefined });
  await p.room.start(board);
  return p;
}
const settle = () => vi.advanceTimersByTimeAsync(400);

describe("working together", () => {
  it("both people end up with the same board, also after deleting", async () => {
    const f = fake();
    const b = newBoard("home", "Trip", { items: [newItem("note", 0, 0, 1, { text: "one" }, 1)], lines: [] }, 1);
    const a = await person(f.tree, "ann", b);
    a.room.push(b);
    await settle();
    const c = await person(f.tree, "ben", { ...b, name: "Shared board", u: 0, items: [], lines: [] });
    await settle();
    expect(c.board.name).toBe("Trip");
    expect(c.board.items[0].text).toBe("one");
    c.board = withContent(c.board, { items: [...c.board.items, newItem("note", 9, 9, 2, { text: "two" }, 5)], lines: [] }, 5);
    c.room.push(c.board);
    await settle();
    expect(a.board.items).toHaveLength(2);
    a.board = withContent(a.board, { items: a.board.items.slice(1), lines: [] }, 9);
    a.room.push(a.board);
    await settle();
    expect(c.board.items.map((i) => i.text)).toEqual(["two"]);
    const quiet = f.writes();
    await vi.advanceTimersByTimeAsync(5000);
    expect(f.writes()).toBe(quiet); // no endless back and forth
  });
  it("shows where others are, and ignores broken data", async () => {
    const f = fake();
    const b = newBoard("home", "x", { items: [], lines: [] }, 1);
    const [a, c] = [await person(f.tree, "ann", b), await person(f.tree, "ben", b)];
    a.room.presence({ x: 10, y: 20, s: ["card"], f: undefined });
    await settle();
    expect(c.people).toMatchObject([{ name: "ann", x: 10, y: 20, s: ["card"] }]);
    await f.tree.update({ [`here/${b.id}/bad~1`]: "{", [`boards/${b.id}/items/evil`]: JSON.stringify({ id: "evil", kind: "link", url: "javascript:alert(1)" }) });
    await settle();
    expect(c.people).toHaveLength(1);
    expect(c.board.items).toHaveLength(0);
    a.room.close();
    await settle();
    expect(c.people).toHaveLength(0);
  });
  it("someone who can only look never sends anything", async () => {
    const f = fake();
    const b = newBoard("home", "x", { items: [newItem("note", 0, 0, 1, {}, 1)], lines: [] }, 1);
    const v = await person(f.tree, "vic", b, false);
    v.room.push(withContent(b, { items: [], lines: [] }, 9));
    await settle();
    expect([...f.data.keys()].filter((k) => k.startsWith("boards/"))).toEqual([]);
  });
  it("turns emails into keys and back", () => {
    expect(personKey(" Ann.B@Mail.example.COM ")).toBe("ann,b@mail,example,com");
    expect(emailOf("ann,b@mail,example,com")).toBe("ann.b@mail.example.com");
    for (const bad of ["", "ann", "a/b@x.com", "a,b@x.com", "a b@x.com"]) expect(personKey(bad)).toBeNull();
  });
});
