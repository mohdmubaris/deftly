import { expect, test } from "@playwright/test";
import { ownAddress } from "./helpers";

test("home page shows the hero, tools and the PC launching-soon badge", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Scan, convert and shrink files");
  await expect(page.getByTestId("badge-pc").first()).toContainText("Launching soon");
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(8);
  const phone = (page.viewportSize()?.width ?? 1280) < 640;
  await expect(page.getByTestId("badge-appstore").locator("visible=true").first()).toBeVisible();
  if (phone) {
    // Phones: the first four tools are on the first screen, and tapping one opens it.
    for (const id of ["scanner", "qr", "background", "compressor"]) await expect(page.getByTestId(`tool-card-${id}`)).toBeInViewport();
    await page.getByTestId("tool-card-compressor").click();
    await expect(page).toHaveURL(/\/tools\/compressor$/);
  } else {
    await page.getByTestId("hero-cta").click();
    await expect(page).toHaveURL(/\/tools$/);
  }
  expect(errors).toEqual([]);
});

test("nothing runs off the side of a small phone", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/", "/tools", "/pricing", "/download", "/blog", "/sign-in", "/sign-up", "/account", "/privacy", "/terms", "/refunds", "/cookies", "/payments", "/acceptable-use", "/about", "/tools/pdf-scanner", "/tools/qr-barcode", "/tools/compressor", "/tools/background-remover", "/tools/image-converter"]) {
    await page.goto(path);
    if (path === "/") {
      // The bell is for signed-in people
      await expect(page.getByTestId("notification-bell")).toHaveCount(0);
      await page.getByTestId("theme-menu").click();
      await expect(page.getByTestId("theme-dark")).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId("theme-system")).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
});

test("every public page loads", async ({ page }) => {
  for (const path of ["/tools", "/pricing", "/blog", "/blog/svg-vs-png", "/convert", "/convert/heic-to-jpg", "/how-to", "/how-to/sign-a-pdf-online", "/tools/notes", "/tools/pdf-editor", "/download", "/library", "/privacy", "/terms", "/refunds", "/payments", "/cookies", "/acceptable-use", "/for", "/for/students", "/about", "/account", "/account/delete", "/sign-in", "/sign-up", "/forgot-password"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1").first(), path).toBeVisible();
  }
});

test("newsletter: sign up in the footer, repeat sign-ups look the same", async ({ page }) => {
  await ownAddress(page);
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

test("phones get the app bar; larger screens don't", async ({ page }) => {
  await page.goto("/");
  const bar = page.getByTestId("bottom-nav");
  if ((page.viewportSize()?.width ?? 1280) >= 768) return expect(bar).toBeHidden();
  await expect(bar).toBeInViewport({ ratio: 1 });
  await page.getByTestId("tab-new").click();
  await page.getByRole("dialog").getByRole("link", { name: "Scan a document" }).click();
  await expect(page).toHaveURL(/\/tools\/pdf-scanner$/);
  await expect(page.getByRole("dialog")).toBeHidden();
  for (const [tab, url] of [["tab-files", /\/library$/], ["tab-profile", /\/account$/], ["tab-tools", /\/tools$/], ["tab-home", /\/$/]] as const) {
    await page.getByTestId(tab).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByTestId(tab)).toHaveAttribute("aria-current", "page");
  }
});

test("the tools come before the banners", async ({ page }) => {
  await page.goto("/");
  const top = (sel: string) => page.locator(sel).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  expect(await top("#tools")).toBeLessThan(await top('[data-testid="promo-banners"]'));
});

test("the page doesn't zoom on phones", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /maximum-scale=1.*user-scalable=no/);
  if ((page.viewportSize()?.width ?? 1280) >= 768) return;
  // iPhones zoom in when a text box is smaller than 16px
  for (const id of ["auth-email", "auth-password", "newsletter-email"]) {
    expect(await page.getByTestId(id).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), id).toBeGreaterThanOrEqual(16);
  }
});
