import { expect, test, type Browser, type Page } from "@playwright/test";
import { devSignIn, OWNER } from "./helpers";

const items = (page: Page, kind?: string) => page.locator(`[data-item]${kind ? `[data-kind="${kind}"]` : ""}`);
const address = (n: string) => `${n}-${test.info().project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
async function friend(browser: Browser, email: string, next: string) {
  const page = await (await browser.newContext()).newPage();
  await devSignIn(page, email, next);
  return page;
}
async function board(page: Page, who: string) {
  await devSignIn(page, who, "/boards");
  await page.getByTestId("template-blank").click();
  await expect(page.getByTestId("board-canvas")).toBeVisible();
}
const out = (page: Page) => page.mouse.click(16, 300);
async function note(page: Page, text: string) {
  await page.getByTestId("add-note").click();
  await page.keyboard.type(text);
  await out(page);
}

test("a friend added by email edits together, live, until access is removed", async ({ page, browser }) => {
  const [ann, ben] = [address("ann"), address("ben")];
  await board(page, ann);
  await note(page, "Book the venue");
  await page.getByTestId("share").click();
  await page.getByLabel("Email of the person to add").fill(ben);
  await page.getByTestId("share-add").click();
  await expect(page.getByLabel(`Access for ${ben}`)).toHaveValue("edit");
  await page.keyboard.press("Escape");

  const b = await friend(browser, ben, "/boards");
  await b.getByTestId("invited-tile").click();
  await expect(items(b, "note")).toHaveText(/Book the venue/);
  await expect(b.getByTestId("share")).toHaveCount(0);
  // Both see each other's pointer
  await b.mouse.move(400, 300);
  await expect(page.getByTestId("cursor")).toHaveCount(1);
  // New cards and typing show up on the other side
  await b.getByTestId("add-todo").click();
  await expect(items(page, "todo")).toHaveCount(1);
  await out(b);
  await note(b, "Ask about parking");
  await expect(items(page, "note").filter({ hasText: "Ask about parking" })).toHaveCount(1);
  // Undo on one side leaves the other person's work alone
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(items(b, "note").filter({ hasText: "Ask about parking" })).toHaveCount(1);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(items(b, "note").filter({ hasText: "Book the venue" })).toHaveCount(1);
  // Access removed: the board closes for them
  await page.getByTestId("share").click();
  await page.getByRole("button", { name: `Remove ${ben}` }).click();
  await expect(b.getByTestId("board-canvas")).toHaveCount(0, { timeout: 30_000 });
  await b.context().close();
});

test("a view link opens read-only, and strangers without access are turned away", async ({ page, browser }) => {
  await board(page, address("own"));
  await note(page, "Look but do not touch");
  const id = new URL(page.url()).searchParams.get("b")!;
  const v = await friend(browser, address("vic"), `/boards?b=${id}`);
  await expect(v.getByTestId("no-access")).toBeVisible();
  await page.getByTestId("share").click();
  await page.getByTestId("link-view").click();
  await expect(page.getByTestId("link-view")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("copy-link")).toBeEnabled();
  await v.getByRole("button", { name: "Try again" }).click();
  await expect(items(v, "note")).toHaveText(/Look but do not touch/);
  await expect(v.getByText("View only")).toBeVisible();
  await expect(v.getByTestId("board-tools")).toHaveCount(0);
  await items(v, "note").click();
  await v.keyboard.press("Delete");
  await expect(items(v, "note")).toHaveCount(1);
  // The live service refuses a viewer too, not only the screen
  const refused = await v.evaluate(async (b) => {
    const token = JSON.parse(Object.values(localStorage).find((x) => x.includes("devs_")) ?? "{}").token as string;
    return (await fetch("/api/v1/dev-live", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ update: { [`boards/${b}/items/x`]: "{}" } }) })).status;
  }, id);
  expect([401, 403]).toContain(refused);
  await v.context().close();
});

test("the dashboard decides what people can do on boards", async ({ page, browser }) => {
  await devSignIn(page, OWNER, "/manage#boards");
  const save = async () => {
    await page.getByTestId("admin-save-settings").click();
    await expect(page.getByTestId("admin-save-settings")).toHaveCount(0);
  };
  const flip = (name: string | RegExp) => page.getByRole("switch", { name }).click();
  await flip("People can share boards");
  await flip("Shapes");
  await flip("Small notes in the corner");
  await page.locator("#bo-title").fill("Plan it on a board");
  await save();
  try {
    const u = await friend(browser, address("user"), "/boards");
    await u.getByTestId("template-blank").click();
    await expect(u.getByTestId("add-note")).toBeVisible();
    await expect(u.getByTestId("share")).toHaveCount(0);
    await expect(u.getByTestId("add-shape")).toHaveCount(0);
    await note(u, "Hi");
    await items(u, "note").click();
    await expect(u.getByTestId("side-tools")).toBeVisible();
    await expect(u.getByRole("button", { name: "Add a small note" })).toHaveCount(0);
    await u.context().close();
    const guest = await (await browser.newContext()).newPage();
    await guest.goto("/boards");
    await expect(guest.getByRole("heading", { name: "Plan it on a board" })).toBeVisible();
    await flip("Boards are on");
    await save();
    await guest.goto("/boards");
    await expect(guest.getByTestId("boards-off")).toBeVisible();
    await expect(guest.locator('header a[href="/boards"]')).toHaveCount(0);
    await guest.context().close();
  } finally {
    await page.reload();
    for (const n of ["Boards are on", "People can share boards", "Shapes", "Small notes in the corner"]) {
      const s = page.getByRole("switch", { name: n });
      if ((await s.getAttribute("aria-checked")) !== "true") await s.click();
    }
    await page.locator("#bo-title").fill("Put a whole project on one board");
    await save();
  }
});
