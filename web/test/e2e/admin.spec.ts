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
  await page.getByLabel("Text").fill(`Hello from the dashboard ${Date.now()}`);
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
