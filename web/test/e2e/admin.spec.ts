import { expect, test } from "@playwright/test";
import { devSignIn, OWNER } from "./helpers";

test("non-admins can't open the dashboard", async ({ page }) => {
  await devSignIn(page, "nobody@example.com", "/manage");
  await expect(page.getByTestId("admin-gate")).toContainText("No access");
});

test("owner manages access, keys and site settings", async ({ page }) => {
  await devSignIn(page, OWNER, "/manage");
  await expect(page.getByTestId("admin-email")).toHaveText(OWNER);

  // Give someone access
  await page.getByTestId("admin-nav-admins").click();
  const helper = `helper-${Date.now()}@example.com`;
  await page.getByTestId("admin-add-email").fill(helper);
  await page.getByTestId("admin-add-submit").click();
  await expect(page.getByTestId("admin-list")).toContainText(helper);

  // Save an API key — only the last 4 characters come back
  await page.getByTestId("admin-nav-integrations").click();
  const card = page.getByTestId("integration-serpapi");
  await expect(card).toBeVisible();
  const keyInput = page.getByTestId("integration-key-serpapi");
  // Already connected from an earlier run? Open the "replace key" form first.
  if (!(await keyInput.isVisible())) await card.getByRole("button", { name: /Replace key|Override/ }).click();
  await keyInput.fill("serp-test-key-000011112222");
  await page.getByTestId("integration-save-serpapi").click();
  await expect(page.getByTestId("integration-serpapi")).toContainText("••••2222");
  await expect(page.locator("body")).not.toContainText("serp-test-key-000011112222");

  // Turn on the site banner and see it on the website
  await page.getByTestId("admin-nav-site").click();
  const bannerSwitch = page.getByRole("switch", { name: "Show banner" });
  if ((await bannerSwitch.getAttribute("aria-checked")) !== "true") await bannerSwitch.click();
  await page.locator("#b-text").fill(`Hello from the dashboard ${Date.now()}`);
  await page.getByTestId("admin-save-settings").click();
  await expect(page.getByText(/Saved/)).toBeVisible();
  await page.goto("/");
  await expect(page.getByTestId("site-banner")).toContainText("Hello from the dashboard");
  await expect(page.getByTestId("site-banner")).toBeVisible();

  // Clean up: banner off again
  await page.goto("/manage#site");
  await page.getByRole("switch", { name: "Show banner" }).click();
  await page.getByTestId("admin-save-settings").click();
  await expect(page.getByText(/Saved/)).toBeVisible();

  // The change is in the activity log
  await page.getByTestId("admin-nav-audit").click();
  await expect(page.getByTestId("audit-list")).toContainText("config");
});

test("owner can send a (simulated) push notification", async ({ page }) => {
  await devSignIn(page, OWNER, "/manage#notifications");
  await page.getByTestId("admin-nav-notifications").click();
  await page.getByTestId("push-title").fill("Test title");
  await page.getByTestId("push-body").fill("Test body");
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("push-send").click();
  await expect(page.getByTestId("push-history")).toContainText("Test title");
});

test("owner sees subscribers and payment settings; secrets come back masked", async ({ page }) => {
  const email = `list-${Date.now()}@example.test`;
  await page.request.post("/api/v1/newsletter", { data: { email } });
  await devSignIn(page, OWNER, "/manage");
  await page.getByTestId("admin-nav-newsletter").click();
  await expect(page.getByTestId("subscribers-list")).toContainText(email);
  const download = page.waitForEvent("download");
  await page.getByTestId("subscribers-csv").click();
  expect((await download).suggestedFilename()).toMatch(/snapdeft-subscribers-.*\.csv/);

  await page.getByTestId("admin-nav-analytics").click();
  await expect(page.getByTestId("analytics-export-csv")).toBeVisible();

  await page.getByTestId("admin-nav-payments").click();
  await page.getByLabel("Payment provider").selectOption("stripe");
  const field = page.getByTestId("secret-stripe-secret-test");
  await field.locator("input").fill("sk_test_0000000000000000000009876");
  await field.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("admin-payments")).toBeVisible();
  await page.getByLabel("Payment provider").selectOption("stripe");
  await expect(page.getByTestId("secret-stripe-secret-test")).toContainText("9876");
  await expect(page.locator("body")).not.toContainText("sk_test_0000");
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("secret-stripe-secret-test").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByTestId("secret-stripe-secret-test")).toContainText("Not set");
});

test("the dashboard shows new data without a refresh", async ({ page, request }) => {
  await devSignIn(page, OWNER, "/manage");
  await page.getByTestId("admin-nav-newsletter").click();
  await expect(page.getByTestId("admin-live")).toBeVisible();
  const email = `live-${Date.now()}@example.test`;
  await page.waitForTimeout(1500);
  expect((await request.post("/api/v1/newsletter", { data: { email } })).status()).toBe(200);
  await expect(page.getByText(email)).toBeVisible({ timeout: 25_000 });
});

test("a message to everyone shows up in the website's bell", async ({ page }) => {
  await devSignIn(page, OWNER, "/manage");
  await page.getByTestId("admin-nav-notifications").click();
  const title = `Bell ${Date.now()}`;
  await page.getByTestId("push-title").fill(title);
  await page.locator("#n-body").fill("New Wi-Fi cards");
  await page.locator("#n-link").fill("snapdeft://tool/qr");
  page.once("dialog", (d) => d.accept());
  await page.getByTestId("push-send").click();
  const item = page.getByTestId("push-item").filter({ hasText: title });
  await expect(item).toBeVisible();
  // What visitors get never says who sent it
  const feed = async () => {
    const { token } = await page.evaluate(() => Object.values(localStorage).map((v) => { try { return JSON.parse(v); } catch { return null; } }).find((v) => v?.token?.startsWith?.("devs_")));
    return (await page.request.get("/api/v1/notifications", { headers: { authorization: `Bearer ${token}` } })).text();
  };
  expect((await page.request.get("/api/v1/notifications")).status()).toBe(401);
  const raw = await feed();
  expect(raw).toContain(title);
  expect(raw).not.toContain(OWNER);
  await page.goto("/");
  await expect(page.getByTestId("notification-count")).toBeVisible();
  await page.getByTestId("notification-bell").click();
  await page.getByTestId("notification-panel").getByText(title).click();
  await expect(page).toHaveURL(/\/tools\/qr-barcode$/);
  await expect(page.getByTestId("notification-count")).toHaveCount(0);

  // Someone who joins later doesn't get older messages
  const later = await (await page.context().browser()!.newContext()).newPage();
  await devSignIn(later, `late-${Date.now()}@example.test`);
  await later.setViewportSize({ width: 320, height: 640 });
  await later.getByTestId("notification-bell").click();
  await expect(later.getByTestId("notification-panel")).toContainText("all caught up");
  await expect(later.getByTestId("notification-panel")).toBeInViewport({ ratio: 1 });
  expect(await later.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await later.context().close();

  // Correct it, then take it back
  await page.goto("/manage#notifications");
  await item.getByRole("button", { name: "Edit" }).click();
  await page.locator("#n-body").fill("Corrected text");
  await page.getByTestId("push-send").click();
  await expect(item).toContainText("Corrected text");
  await expect(item).toContainText("edited");
  expect(await feed()).toContain("Corrected text");
  page.once("dialog", (d) => d.accept());
  await item.getByRole("button", { name: "Revoke" }).click();
  await expect(item).toContainText("revoked");
  expect(await feed()).not.toContain(title);
});

test("visits show up in analytics without refreshing", async ({ page, browser }) => {
  await devSignIn(page, OWNER, "/manage");
  await page.getByTestId("admin-nav-analytics").click();
  const views = page.getByTestId("analytics-pageviews");
  await expect(views).toBeVisible();
  const before = Number((await views.innerText()).replace(/\D/g, ""));
  const visitor = await (await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" })).newPage();
  for (const p of ["/", "/pricing", "/tools"]) {
    await Promise.all([visitor.waitForRequest((r) => r.url().includes("/api/v1/collect")), visitor.goto(p)]);
  }
  await expect.poll(async () => Number((await views.innerText()).replace(/\D/g, "")), { timeout: 12_000 }).toBeGreaterThanOrEqual(before + 3);
  await expect(page.getByTestId("analytics-active-now")).not.toHaveText("0");
  await visitor.context().close();
});
