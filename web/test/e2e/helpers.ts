import type { Page } from "@playwright/test";

/** Owner email used by the dev server (matches SUPER_ADMIN_EMAILS). */
export const OWNER = process.env.SUPER_ADMIN_EMAILS?.split(",")[0]?.trim() || "mohdmubaris1@gmail.com";

/** Signs in with the local development sign-in (no Firebase needed). */
export async function devSignIn(page: Page, email: string, next = "/account") {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-submit").click();
  await page.waitForURL(`**${next}`);
}
