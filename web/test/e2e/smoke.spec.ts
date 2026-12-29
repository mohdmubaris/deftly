import { expect, test } from "@playwright/test";

test("home page shows the hero, tools and the PC launching-soon badge", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Scan, convert and shrink files");
  await expect(page.getByTestId("badge-pc").first()).toContainText("Launching soon");
  await expect(page.getByTestId("badge-appstore").first()).toBeVisible();
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(8);
  await page.getByTestId("hero-cta").click();
  await expect(page).toHaveURL(/\/tools$/);
  expect(errors).toEqual([]);
});

test("every public page loads", async ({ page }) => {
  for (const path of ["/tools", "/pricing", "/blog", "/blog/svg-vs-png", "/convert", "/convert/heic-to-jpg", "/how-to", "/how-to/sign-a-pdf-online", "/tools/notes", "/tools/pdf-editor", "/download", "/library", "/privacy", "/terms", "/refunds", "/payments", "/cookies", "/acceptable-use", "/for", "/for/students", "/about", "/account", "/account/delete", "/sign-in", "/sign-up", "/forgot-password"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1").first(), path).toBeVisible();
  }
});

test("newsletter: sign up in the footer, repeat sign-ups look the same", async ({ page }) => {
  await page.goto("/pricing");
  const form = page.getByRole("contentinfo");
  const email = `reader-${Date.now()}@example.test`;
  await form.getByTestId("newsletter-email").fill(email);
  await form.getByTestId("newsletter-submit").click();
  await expect(form.getByTestId("newsletter-done")).toBeVisible();
  expect((await page.request.post("/api/v1/newsletter", { data: { email } })).status()).toBe(200);
});

test("converter pages open the tool with the format already chosen", async ({ page }) => {
  await page.goto("/convert/webp-to-png");
  await page.getByRole("link", { name: "Convert WebP to PNG" }).click();
  await expect(page).toHaveURL(/image-converter\?from=webp&to=png/);
});
