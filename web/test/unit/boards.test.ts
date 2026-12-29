import { describe, expect, it } from "vitest";
import { boardSchema, boardVersion, insideGroup, mergeBoards, newBoard, newItem, newSpace, template, TEMPLATES, toUrl, withContent, type Board, type Space } from "@/lib/boards/model";
import type { BoardFile } from "@/lib/client/boards-db";
import { DriveSync, type SyncStore } from "@/lib/client/boards-drive";

const note = (text: string, u = 1) => newItem("note", 0, 0, 1, { text }, u);

describe("boards", () => {
  it("keeps edits made on two devices, and deletes stick", () => {
    const [a, b, c] = [note("a"), note("b"), note("c")];
    const start = newBoard("home", "Work", { items: [a, b, c], lines: [{ id: "l", a: a.id, b: b.id, u: 1 }] }, 1);
    const phone = withContent(start, { items: [{ ...a, text: "phone" }, b, c], lines: start.lines }, 10);
    const laptop = withContent(start, { items: [a, c, note("new")], lines: start.lines }, 20); // removes b
    for (const m of [mergeBoards(phone, laptop), mergeBoards(laptop, phone)]) {
      expect(m.items.map((i) => i.text).sort()).toEqual(["c", "new", "phone"]);
      expect(m.lines).toEqual([]);
    }
    expect(boardVersion(mergeBoards(phone, laptop))).toBe(boardVersion(mergeBoards(laptop, phone)));
  });
  it("undo brings a deleted card back for good", () => {
    const a = note("a");
    const start = newBoard("home", "x", { items: [a], lines: [] }, 1);
    const deleted = withContent(start, { items: [], lines: [] }, 5);
    const undone = withContent(deleted, { items: [a], lines: [] }, 9);
    expect(mergeBoards(deleted, undone).items).toHaveLength(1);
  });
  it("only accepts web links", () => {
    expect(toUrl("example.com/a")).toBe("https://example.com/a");
    expect(toUrl("http://example.com")).toBe("http://example.com/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "hello", "two words.com", "file:///c:/x", ""]) expect(toUrl(bad)).toBeNull();
    const b = newBoard("home", "x", { items: [newItem("link", 0, 0, 1, { url: "https://a.com" })], lines: [] });
    expect(boardSchema.safeParse(b).success).toBe(true);
    b.items[0].url = "javascript:alert(1)";
    expect(boardSchema.safeParse(b).success).toBe(false);
  });
  it("templates are valid boards and groups hold their cards", () => {
    for (const t of TEMPLATES) expect(boardSchema.safeParse(newBoard("home", t.name, template(t.id))).success).toBe(true);
    const { items } = template("week");
    expect(insideGroup(items, items[0]).map((i) => i.text)).toEqual(["Drag me to Doing", "Then to Done"]);
    expect(insideGroup(items, items[1])).toEqual([]);
  });
});

/** A tiny stand-in for Google Drive that both devices talk to. */
function fakeDrive() {
  const files = new Map<string, { id: string; name: string; appProperties: Record<string, string>; data: string | Blob }>();
  let n = 0;
  let uploads = 0;
  const open = new Map<string, { name: string; appProperties: Record<string, string> }>();
  const http = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer key");
    const m = init.method ?? "GET";
    if (m !== "GET") uploads++;
    if (m === "GET" && u.searchParams.get("alt") === "media") return new Response(files.get(u.pathname.split("/").pop()!)!.data);
    if (m === "GET") return Response.json({ files: [...files.values()].map(({ data: _d, ...f }) => f) });
    if (u.searchParams.get("uploadType") === "resumable") {
      open.set(`s${++n}`, JSON.parse(String(init.body)));
      return new Response(null, { headers: { location: `https://www.googleapis.com/session/s${n}` } });
    }
    if (m === "PUT") {
      const f = { id: `f${++n}`, ...open.get(u.pathname.split("/").pop()!)!, data: init.body as Blob };
      files.set(f.id, f);
      return Response.json(f);
    }
    if (u.searchParams.get("uploadType") === "multipart") {
      const parts = String(init.body).split("\r\n\r\n").slice(1).map((p) => p.split("\r\n--")[0]);
      const id = m === "PATCH" ? u.pathname.split("/").pop()! : `f${++n}`;
      const f = { ...files.get(id), id, ...JSON.parse(parts[0]), data: parts[1] };
      files.set(id, f);
      return Response.json(f);
    }
    const f = { id: `f${++n}`, ...JSON.parse(String(init.body)), data: "" };
    files.set(f.id, f);
    return Response.json(f);
  }) as typeof fetch;
  return { http, files, uploads: () => uploads };
}
function device() {
  const boards = new Map<string, Board>();
  const files = new Map<string, BoardFile>();
  let spaces: Space[] = [{ ...newSpace("My space", "yellow", 0, 1), id: "home" }];
  const store: SyncStore = {
    boards: async () => [...boards.values()],
    putBoard: async (b) => (boards.set(b.id, boards.has(b.id) ? mergeBoards(boards.get(b.id)!, b) : b), boards.get(b.id)!),
    spaces: async () => spaces,
    putSpaces: async (s) => void (spaces = s),
    file: async (id) => files.get(id),
    fileIds: async () => new Set(files.keys()),
    putFile: async (f) => void files.set(f.id, f),
  };
  return { store, boards, files, spaces: () => spaces };
}

describe("Google Drive", () => {
  it("brings two devices together, with files, and sends nothing when nothing changed", async () => {
    const drive = fakeDrive();
    const [phone, laptop] = [device(), device()];
    const p = new DriveSync(phone.store, "key", drive.http);
    const l = new DriveSync(laptop.store, "key", drive.http);

    const file = { id: "pic", name: "Logo é.png", type: "image/png", size: 3 };
    phone.files.set("pic", { ...file, blob: new Blob(["png"]) });
    const b = newBoard("home", "Client A", { items: [newItem("image", 0, 0, 1, { file }), note("hello — مرحبا")], lines: [] });
    phone.boards.set(b.id, b);
    await phone.store.putSpaces([...phone.spaces(), newSpace("Client A", "blue", 1)]);
    await p.sync();
    await l.sync();
    expect(laptop.boards.get(b.id)).toEqual(b);
    expect(laptop.spaces().map((s) => s.name)).toEqual(["My space", "Client A"]);
    expect(await (await l.fetchFile(file))!.blob.text()).toBe("png");

    // Both edit before the next sync
    phone.boards.set(b.id, withContent(phone.boards.get(b.id)!, { items: [...b.items, note("from phone")], lines: [] }, Date.now() + 10));
    laptop.boards.set(b.id, withContent(laptop.boards.get(b.id)!, { items: [b.items[1], note("from laptop")], lines: [] }, Date.now() + 20));
    await p.sync();
    await l.sync();
    await p.sync();
    const texts = (d: typeof phone) => d.boards.get(b.id)!.items.map((i) => i.text ?? i.kind).sort();
    expect(texts(phone)).toEqual(["from laptop", "from phone", "hello — مرحبا"]);
    expect(texts(laptop)).toEqual(texts(phone));

    const before = drive.uploads();
    await Promise.all([p.sync(), l.sync()]);
    expect(drive.uploads()).toBe(before);
  });
  it("asks to connect again when the permission has run out", async () => {
    const s = new DriveSync(device().store, "key", (async () => new Response("{}", { status: 401 })) as typeof fetch);
    await expect(s.sync()).rejects.toMatchObject({ status: 401 });
  });
});

describe("spreadsheets and AI answers", () => {
  it("makes an Excel file that Excel's own format reader opens", async () => {
    const { default: ExcelJS } = await import("exceljs");
    const { buildXlsx } = await import("@/lib/boards/xlsx");
    const bytes = buildXlsx([
      { name: "Client: A/B", cols: ["Task", "Cost"], rows: [["=HYPERLINK(\"x\")", "120.5"], ["Call <Sara> & مرحبا", "007"]] },
      { name: "Client: A/B", cols: ["Task"], rows: [] },
    ]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Client A B", "Client A B 2"]);
    const ws = wb.worksheets[0];
    expect(ws.getCell("A2").type).toBe(ExcelJS.ValueType.String);
    expect(ws.getCell("B2").value).toBe(120.5);
    expect(ws.getCell("A3").value).toBe("Call <Sara> & مرحبا");
    expect(ws.getCell("B3").value).toBe("007");
  });
  it("turns every kind of AI answer into valid cards", async () => {
    const { AI_RESULT, aiItems, describe: read, sheetsOf } = await import("@/lib/boards/model");
    const answers = [
      { action: "table" as const, result: AI_RESULT.table.parse({ title: "T", columns: ["A", "B"], rows: [["1"], ["2", "3", "4"]] }) },
      { action: "todo" as const, result: AI_RESULT.todo.parse({ title: "T", items: ["Call", ""] }) },
      { action: "ideas" as const, result: AI_RESULT.ideas.parse({ ideas: ["a", "b", "c"] }) },
      { action: "board" as const, result: AI_RESULT.board.parse({ title: "T", groups: [{ name: "G", notes: ["n"], tasks: ["t"] }] }) },
    ];
    for (const a of answers) expect(boardSchema.safeParse(newBoard("home", "x", { items: aiItems(a, 0, 0, 1), lines: [] })).success).toBe(true);
    const items = [...aiItems(answers[0], 0, 0, 1), ...aiItems(answers[1], 600, 0, 2)];
    expect(items[0].table!.rows).toEqual([["1", ""], ["2", "3"]]);
    expect(sheetsOf(items).map((s) => s.rows.length)).toEqual([2, 1]);
    const plan = aiItems(answers[3], 0, 0, 1);
    expect(insideGroup(plan, plan[0])).toHaveLength(2);
    expect(read(plan)).toContain("## G\nn");
  });
});
