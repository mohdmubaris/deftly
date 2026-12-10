import { expect, test } from "@playwright/test";

test("home page shows the hero, tools and the PC launching-soon badge", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Everyday tools");
  await expect(page.getByTestId("badge-pc").first()).toContainText("Launching soon");
  await expect(page.getByTestId("badge-appstore").first()).toBeVisible();
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(6);
  await page.getByTestId("hero-cta").click();
  await expect(page).toHaveURL(/\/tools$/);
  expect(errors).toEqual([]);
});

test("every public page loads", async ({ page }) => {
  for (const path of ["/tools", "/download", "/library", "/privacy", "/terms", "/account", "/account/delete", "/sign-in", "/sign-up", "/forgot-password"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});
