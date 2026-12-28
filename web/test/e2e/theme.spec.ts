import { expect, test } from "@playwright/test";
import { devSignIn } from "./helpers";

test("appearance: dark mode, preset colours and a custom colour persist", async ({ page }) => {
  // Colour themes are for signed-in people
  await devSignIn(page, "themes@example.test");
  await page.goto("/");
  await page.getByTestId("theme-menu").click();
  await page.getByTestId("theme-dark").click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/account");
  await page.getByTestId("accent-ruby").click();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "ruby");

  // Custom colour via the colour picker
  await page.locator('[data-testid="accent-custom"] input[type="color"]').fill("#22aa55");
  await expect(page.locator("html")).toHaveAttribute("data-accent", "custom");
  const accent = await page.evaluate(() => document.documentElement.style.getPropertyValue("--accent"));
  expect(accent.toLowerCase()).toBe("#22aa55");

  // Survives a reload (applied before paint)
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveAttribute("data-accent", "custom");

  await page.getByTestId("accent-crimson").click();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "crimson");
});

test("⌘K search jumps to a tool", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("textbox", { name: "Search tools and pages" });
  await expect(box).toBeVisible();
  await box.fill("wifi");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/tools\/qr-barcode$/);
});
