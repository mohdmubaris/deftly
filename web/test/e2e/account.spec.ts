import { expect, test } from "@playwright/test";
import { devSignIn } from "./helpers";

test("sign in, see the account, sign out", async ({ page }) => {
  await devSignIn(page, "person@example.com");
  await expect(page.getByTestId("account-email")).toContainText("person@example.com");
  await expect(page.getByTestId("ai-usage")).toBeVisible();
  await page.getByTestId("sign-out").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("header-sign-in")).toBeVisible();
});

test("delete account needs a typed confirmation and then signs out", async ({ page }) => {
  await devSignIn(page, `leaver-${Date.now()}@example.com`, "/account/delete");
  const button = page.getByTestId("confirm-delete-button");
  await expect(button).toBeDisabled();
  await page.getByTestId("confirm-delete").fill("DELETE");
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByTestId("delete-done")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByText("You're not signed in")).toBeVisible();
});

test("My files shows a friendly empty state", async ({ page }) => {
  await page.goto("/library");
  await expect(page.getByTestId("library-empty")).toBeVisible();
});

test("the appearance and account menus never sit on top of each other", async ({ page }) => {
  await devSignIn(page, "menus@example.test");
  test.skip((page.viewportSize()?.width ?? 1280) < 768, "phones open the Profile screen instead of a menu");
  await page.getByTestId("theme-menu").click();
  await expect(page.getByTestId("theme-dark").first()).toBeVisible();
  await page.getByTestId("account-menu").click();
  await expect(page.getByRole("link", { name: "Password and passkeys" })).toBeVisible();
  await expect(page.locator("header").getByTestId("theme-dark")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "Password and passkeys" })).toHaveCount(0);
});

test("add a passkey, sign out and sign back in with it", async ({ page }, info) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  const email = `passkey-${Date.now()}@example.com`;
  await devSignIn(page, email);
  await page.getByTestId("add-passkey").click();
  const message = page.locator("[data-sonner-toast]").filter({ hasText: "Passkey added" });
  await expect(message).toBeVisible();
  if (info.project.name === "mobile") {
    // Phones: messages come up from the bottom and stay clear of the tab bar
    await expect
      .poll(async () => {
        const m = (await message.boundingBox())!;
        const bar = (await page.getByTestId("bottom-nav").boundingBox())!;
        return m.y > page.viewportSize()!.height / 2 && m.y + m.height <= bar.y;
      })
      .toBe(true);
  }
  await page.getByTestId("sign-out").click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/sign-in");
  await page.getByTestId("auth-passkey").click();
  await expect(page).not.toHaveURL(/sign-in/);
  await page.goto("/account");
  await expect(page.getByTestId("account-email")).toContainText(email);
});
