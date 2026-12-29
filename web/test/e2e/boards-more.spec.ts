import { expect, test, type Page } from "@playwright/test";
import { devSignIn } from "./helpers";

const items = (page: Page, kind: string) => page.locator(`[data-item][data-kind="${kind}"]`);
const start = (page: Page) => devSignIn(page, `more-${test.info().project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`, "/boards");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAYAAAB8ZH1oAAAAFElEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC", "base64");

test("a task and a card get reminders that reach the person's other devices and ring", async ({ page }) => {
  await start(page);
  await page.getByTestId("template-blank").click();
  await page.getByTestId("add-todo").click();
  await page.getByLabel("Item 1").fill("Pay the invoice");
  await page.getByTestId("task-reminder").click();
  const sent = page.waitForResponse((r) => r.url().endsWith("/api/v1/reminders") && r.request().method() === "PUT" && r.ok());
  await page.getByRole("button", { name: /Tomorrow morning/ }).click();
  await expect(page.getByTestId("task-reminder")).toHaveAttribute("aria-label", /Reminder: Tomorrow/);
  expect(((await (await sent).json()) as { reminders: { title: string }[] }).reminders).toMatchObject([{ title: "Pay the invoice" }]);

  // The whole card too
  await page.getByTestId("side-tools").getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Remind me", exact: true }).click();
  await page.getByRole("button", { name: /In 1 hour/ }).click();
  await expect(page.getByTestId("card-reminder")).toBeVisible();
  // Undo takes it off again, redo brings it back
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("card-reminder")).toHaveCount(0);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.getByTestId("card-reminder")).toBeVisible();

  // Another page, a moment before it is due
  await page.route("**/api/v1/reminders", (r) => r.fulfill({ json: { reminders: [{ id: "x1", board: "board-123", name: "Work", title: "Pay the invoice", at: Date.now() + 2500 }] } }));
  await page.goto("/account");
  await expect(page.getByText("Reminder from “Work”")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Open board" })).toBeVisible();
});

test("AI rebuilds a board from a screenshot and an export", async ({ page }) => {
  // The AI company is replaced by a fixed answer; reading and layout are covered by the unit tests.
  await page.route("**/api/v1/config", async (r) => {
    const res = await r.fetch();
    const c = (await res.json()) as { features: object };
    await r.fulfill({ response: res, json: { ...c, features: { ...c.features, aiBoards: true } } });
  });
  let body: { mode: string; images: { type: string; data: string }[]; text: string } | undefined;
  let fail = true;
  await page.route("**/api/v1/ai/board-import", async (r) => {
    body = r.request().postDataJSON();
    if (fail) return r.fulfill({ status: 429, json: { error: { code: "rate_limited", message: "You've used today's free AI credits." } } });
    await r.fulfill({ json: { title: "Website relaunch", groups: [{ name: "Doing", color: "blue", row: 0, across: 1, cards: [{ kind: "todo", title: "Home page", tasks: [{ text: "Write the text", done: true }], tags: [{ name: "Urgent", color: "red" }] }] }] } });
  });
  await start(page);
  await page.getByTestId("open-import").click();
  await expect(page.getByTestId("import-go")).toBeDisabled();
  await page.getByTestId("import-files").setInputFiles([{ name: "notion.png", mimeType: "image/png", buffer: PNG }, { name: "page.html", mimeType: "text/html", buffer: Buffer.from("<h1>Plan</h1><script>window.bad=1</script><ul><li><input type=checkbox checked>Ship</li></ul>") }]);
  await page.getByTestId("import-better").click();
  await page.getByTestId("import-go").click();
  await expect(page.getByRole("alert").filter({ hasText: "free AI credits" })).toBeVisible();
  expect(body).toMatchObject({ mode: "better", images: [{ type: "image/jpeg" }] });
  expect(body!.text).toContain("- [x] Ship");
  expect(body!.text).not.toContain("bad");
  fail = false;
  await page.getByTestId("import-go").click();
  await expect(page.getByTestId("board-name")).toHaveValue("Website relaunch");
  await expect(items(page, "group")).toHaveCount(1);
  await expect(items(page, "todo").getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
  await expect(items(page, "todo")).toContainText("Urgent");
});
