import { expect, test, type Page } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";
import { devSignIn } from "./helpers";

const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAYAAAB8ZH1oAAAAFElEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC", "base64");
const items = (page: Page, kind?: string) => page.locator(`[data-item]${kind ? `[data-kind="${kind}"]` : ""}`);

async function newBoard(page: Page, template = "blank") {
  const who = `boards-${test.info().project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  await devSignIn(page, who, "/boards");
  await page.getByTestId(`template-${template}`).click();
  await expect(page.getByTestId("board-canvas")).toBeVisible();
}
async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
  await page.mouse.up();
}
const middle = async (page: Page, i: ReturnType<typeof items>) => {
  const b = (await i.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
};

test("signed-out visitors see what boards are and how to start", async ({ page }) => {
  await page.goto("/boards");
  await expect(page.getByTestId("boards-intro")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a free account" })).toHaveAttribute("href", /sign-up\?next=\/boards/);
  await expect(page.getByTestId("board-canvas")).toHaveCount(0);
});

test("notes can be written, dragged, undone and are still there after a reload", async ({ page }) => {
  await newBoard(page);
  await page.getByTestId("add-note").click();
  await page.keyboard.type("Call the printer");
  await page.mouse.click(20, 300);
  const note = items(page, "note");
  await expect(note).toHaveText(/Call the printer/);
  const a = await middle(page, note);
  await drag(page, a, 64, 80);
  const b = await middle(page, note);
  expect(Math.abs(b.x - a.x - 64)).toBeLessThan(12);
  expect(Math.abs(b.y - a.y - 80)).toBeLessThan(12);
  await page.getByRole("button", { name: "Undo" }).click();
  expect(Math.abs((await middle(page, note)).x - a.x)).toBeLessThan(3);
  await page.getByTestId("board-name").fill("Café Noor");
  await page.waitForTimeout(600);
  await page.reload();
  await expect(items(page, "note")).toHaveText(/Call the printer/);
  await expect(page.getByTestId("board-name")).toHaveValue("Café Noor");
});

test("photos and files go onto the board and stay in this browser", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => r.method() === "POST" && /photo|menu/i.test(r.postData() ?? "") && sent.push(r.url()));
  await newBoard(page);
  await page.getByTestId("board-files").setInputFiles([
    { name: "photo.png", mimeType: "image/png", buffer: PNG },
    { name: "menu.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") },
  ]);
  await expect(items(page, "image").locator("img")).toBeVisible();
  await expect(items(page, "file")).toContainText("menu.pdf");
  await page.waitForTimeout(600);
  await page.reload();
  await expect(items(page, "image").locator("img")).toBeVisible();
  expect(sent).toEqual([]);
});

test("moving a group moves what is inside it", async ({ page }) => {
  await newBoard(page, "client");
  await page.waitForTimeout(300);
  const spots = () => items(page).evaluateAll((els) => els.map((e) => [(e as HTMLElement).dataset.item!, Math.round(e.getBoundingClientRect().y)] as const));
  const before = await spots();
  const head = page.locator("[data-grouphead]").first();
  const h = (await head.boundingBox())!;
  await drag(page, { x: h.x + h.width / 2, y: h.y + h.height / 2 }, 0, 60);
  const after = new Map(await spots());
  expect(before.filter(([id, y]) => after.get(id)! - y > 40).length).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => new Map(await spots())).toEqual(new Map(before));
});

test("a to-do list downloads as a real Excel file, free", async ({ page }) => {
  await newBoard(page, "client");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Board options" }).click();
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 10_000 }), page.getByRole("button", { name: /as Excel/ }).click()]);
  expect(d.suggestedFilename()).toMatch(/\.xlsx$/);
  const zip = unzipSync(readFileSync((await d.path())!));
  expect(strFromU8(zip["xl/worksheets/sheet1.xml"])).toContain("<row");
});

test("spaces keep clients apart", async ({ page }) => {
  await newBoard(page);
  await page.getByRole("button", { name: "Back to boards" }).click();
  await page.getByTestId("new-space").click();
  await page.getByLabel("Space name").fill("Blue Dune Studio");
  await page.getByTestId("save-space").click();
  await expect(page.getByRole("button", { name: "Blue Dune Studio" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("board-tile")).toHaveCount(0);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByTestId("board-tile")).toHaveCount(1);
});

test("one finger drags a card and the page never scrolls sideways", async ({ page }) => {
  test.skip(!phone(page), "phones only");
  await newBoard(page);
  await page.getByTestId("add-note").click();
  await page.keyboard.type("Hi");
  await page.touchscreen.tap(20, 300);
  const note = items(page, "note");
  const a = await middle(page, note);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x = 0, y = 0) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  await touch("touchStart", a.x, a.y);
  for (let i = 1; i <= 6; i++) await touch("touchMove", a.x + i * 8, a.y + i * 12);
  await touch("touchEnd");
  const b = await middle(page, note);
  expect(b.y - a.y).toBeGreaterThan(50);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const id of ["board-tools", "board-selection"]) {
    const bar = page.getByTestId(id);
    if (await bar.count()) {
      const r = (await bar.boundingBox())!;
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(320);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("AI turns a list into a spreadsheet card, and says when credits run out", async ({ page }) => {
  // The AI company is replaced by a fixed answer; credits and prices are covered by the unit tests.
  await page.route("**/api/v1/config", async (r) => {
    const res = await r.fetch();
    const c = await res.json();
    await r.fulfill({ response: res, json: { ...c, features: { ...c.features, aiBoards: true } } });
  });
  let answer = { status: 200, json: { action: "table", result: { title: "Task plan", columns: ["Task", "When"], rows: [["Send the offer", "Monday"], ["First draft", ""]] } } as object };
  let sent = "";
  await page.route("**/api/v1/ai/board", async (r) => {
    sent = r.request().postData() ?? "";
    await r.fulfill(answer);
  });
  await newBoard(page, "client");
  await page.getByTestId("board-ai").click();
  await expect(page.getByRole("dialog")).toContainText("Uses 1 AI credit.");
  await page.getByRole("button", { name: /Make a spreadsheet/ }).click();
  await expect(items(page, "table")).toHaveCount(1);
  expect(await items(page, "table").locator("input, textarea").evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual(expect.arrayContaining(["Task", "Monday"]));
  expect(sent).toContain("Send the offer");
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 10_000 }), page.getByRole("button", { name: "Download as Excel" }).click()]);
  expect(strFromU8(unzipSync(readFileSync((await d.path())!))["xl/worksheets/sheet1.xml"])).toContain("Monday");
  answer = { status: 429, json: { error: { code: "rate_limited", message: "You've used today's free AI credits." } } };
  await page.getByTestId("board-selection").getByRole("button", { name: "AI", exact: true }).click();
  await page.getByRole("button", { name: /More ideas/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "free AI credits" }).getByRole("link", { name: "See plans" })).toBeVisible();
});

test("on phones every action for a chosen card fits on the screen", async ({ page }) => {
  test.skip(!phone(page), "phones only");
  await newBoard(page, "client");
  await page.setViewportSize({ width: 320, height: 640 });
  await items(page, "note").first().click();
  const r = (await page.getByTestId("side-tools").getByRole("button", { name: "Delete" }).boundingBox())!;
  expect(r.x + r.width).toBeLessThanOrEqual(320);
});

test("the tools beside a card move, copy, attach, note, tag and delete it, and undo covers all of it", async ({ page }) => {
  await newBoard(page);
  await page.getByTestId("add-note").click();
  await page.keyboard.type("Offer");
  await page.mouse.click(16, 300);
  const note = items(page, "note");
  await note.first().click();
  const side = page.getByTestId("side-tools");
  await expect(side).toBeVisible();
  // Move with the grip
  const a = await middle(page, note);
  const g = (await side.getByRole("button", { name: "Drag to move" }).boundingBox())!;
  await drag(page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 40, 64);
  expect((await middle(page, note)).y - a.y).toBeGreaterThan(40);
  // Attach
  const [pick] = await Promise.all([page.waitForEvent("filechooser"), side.getByRole("button", { name: "Attach files" }).click()]);
  await pick.setFiles([{ name: "offer.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") }]);
  await expect(note).toContainText("offer.pdf");
  // Small note
  await side.getByRole("button", { name: "Add a small note" }).click();
  await page.getByLabel("Write a small note").fill("Ask Lina first");
  await page.getByTestId("memos").getByRole("button", { name: "Add" }).click();
  await page.getByTestId("memos").getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "1 small note" })).toBeVisible();
  // Tag
  await side.getByRole("button", { name: "More" }).click();
  await page.getByLabel("New tag").fill("Urgent");
  await page.getByRole("button", { name: "Add tag" }).click();
  await page.keyboard.press("Escape");
  await expect(note).toContainText("Urgent");
  // Copy, then delete the copy
  await side.getByRole("button", { name: "Duplicate" }).click();
  await expect(note).toHaveCount(2);
  await side.getByRole("button", { name: "Delete" }).click();
  await expect(note).toHaveCount(1);
  // Everything back, one step at a time
  const undo = page.getByRole("button", { name: "Undo" });
  await undo.click();
  await expect(note).toHaveCount(2);
  await undo.click();
  await expect(note).toHaveCount(1);
  await undo.click();
  await expect(note).not.toContainText("Urgent");
  await undo.click();
  await expect(page.getByRole("button", { name: "1 small note" })).toHaveCount(0);
  await undo.click();
  await expect(note).not.toContainText("offer.pdf");
  await undo.click();
  await expect.poll(async () => Math.round((await middle(page, note)).y - a.y)).toBeLessThan(3);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Redo" }).click();
  await expect(note).toContainText("Urgent");
  await page.waitForTimeout(600);
  await page.reload();
  await expect(note).toContainText("offer.pdf");
});

test("a folder opens, holds cards and can be left again", async ({ page }) => {
  await newBoard(page);
  await page.getByTestId("add-note").click();
  await page.keyboard.type("Inside");
  await page.mouse.click(16, 300);
  await items(page, "note").click();
  await page.getByTestId("side-tools").getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Put in a new folder" }).click();
  await page.getByLabel("Folder name").first().fill("Photos");
  await page.keyboard.press("Enter");
  await expect(items(page, "note")).toHaveCount(0);
  await page.mouse.click(16, 300);
  await items(page, "folder").click({ position: { x: 60, y: 40 } });
  await expect(items(page, "note")).toHaveText(/Inside/);
  await expect(page.getByTestId("board-name")).toHaveValue("Photos");
  await page.getByTestId("add-todo").click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(items(page)).toHaveCount(1);
  await expect(items(page, "folder")).toContainText("2");
});

test("the style panel changes size, weight, colour and shape as you go", async ({ page }) => {
  await newBoard(page);
  await page.getByTestId("add-note").click();
  await page.keyboard.type("Big news");
  await page.mouse.click(16, 300);
  const note = items(page, "note");
  await note.click();
  await page.getByTestId("open-style").click();
  const panel = page.getByTestId("style-panel");
  await panel.getByRole("spinbutton", { name: "Text size" }).fill("32");
  await page.keyboard.press("Enter");
  await expect(note).toHaveCSS("font-size", "32px");
  await panel.getByRole("button", { name: "Bold text" }).click();
  await expect(note).toHaveCSS("font-weight", "700");
  await panel.getByRole("button", { name: "Fill #1c1a17" }).click();
  await expect(note).toHaveCSS("background-color", "rgb(28, 26, 23)");
  await expect(note).toHaveCSS("color", "rgb(255, 255, 255)"); // stays readable by itself
  await panel.getByRole("button", { name: "Align centre" }).click();
  await expect(note).toHaveCSS("text-align", "center");
  await panel.getByRole("button", { name: "Reset" }).click();
  await expect(note).toHaveCSS("font-size", "15px");
});

test("switch boards, go full screen and change light or dark without leaving the board", async ({ page }) => {
  await newBoard(page);
  await page.getByTestId("board-name").fill("First");
  await page.getByTestId("switch-board").click();
  await page.getByRole("button", { name: "New board" }).click();
  await expect(page.getByTestId("board-name")).toHaveValue("New board");
  await page.getByTestId("switch-board").click();
  await expect(page.getByTestId("switch-to")).toHaveCount(2);
  await page.getByTestId("switch-to").filter({ hasText: "First" }).click();
  await expect(page.getByTestId("board-name")).toHaveValue("First");
  const dark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
  const was = await dark();
  if (phone(page)) {
    await page.getByRole("button", { name: "Board options" }).click();
    await page.getByRole("button", { name: "Switch light or dark" }).click();
  } else await page.getByRole("button", { name: "Light or dark", exact: true }).click();
  await expect.poll(dark).toBe(!was);
  if (phone(page)) return;
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  await expect(page.getByRole("button", { name: "Leave full screen" })).toBeVisible();
  await page.getByRole("button", { name: "Leave full screen" }).click();
  await expect(page.getByRole("button", { name: "Full screen", exact: true })).toBeVisible();
});
