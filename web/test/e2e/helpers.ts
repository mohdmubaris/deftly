import type { Page } from "@playwright/test";

/** Dashboard owner on the test server (set in playwright.config.ts). Never a real address. */
export const OWNER = "owner@example.test";

/** Local-only test password (accounts live in web/.dev-data on this computer). */
const PASSWORD = "e2e-local-password-1";

/** Gives a test its own visitor address, so per-visitor limits stay on without tests tripping each other. */
export const ownAddress = (page: Page) => page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join(".")}` });

/** Signs in with email and password using the local development accounts, creating the account the first time. */
export async function devSignIn(page: Page, email: string, next = "/account") {
  // Each test signs in from its own address, so the 10-a-minute sign-in limit stays on without tripping.
  await ownAddress(page);
  // Create the account first; a 400 means it already exists from an earlier run.
  await page.request.post("/api/v1/dev-auth", { data: { action: "sign-up", email, password: PASSWORD, name: "Test" } });
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill(PASSWORD);
  await page.getByTestId("auth-submit").click();
  await page.waitForURL(`**${next}`);
}
