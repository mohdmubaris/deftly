import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3012);

export default defineConfig({
  testDir: "test/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Locally, drive the Microsoft Edge that ships with Windows (no browser download needed).
    ...(process.env.CI ? {} : { channel: process.env.E2E_CHANNEL ?? "msedge" }),
    trace: "off",
    reducedMotion: "reduce", // also skips the launch splash
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...(process.env.CI ? {} : { channel: process.env.E2E_CHANNEL ?? "msedge" }) } },
    { name: "mobile", use: { ...devices["Pixel 7"], ...(process.env.CI ? {} : { channel: process.env.E2E_CHANNEL ?? "msedge" }) }, testMatch: /(smoke|account|boards|boards-more)\.spec\.ts/ },
  ],
  webServer: {
    // Dev server: development sign-in only works outside production builds.
    command: `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // Blank Firebase settings: tests use local accounts and never touch the real project.
    env: { NEXT_PUBLIC_FIREBASE_API_KEY: "", FIREBASE_SERVICE_ACCOUNT_BASE64: "", FIREBASE_PROJECT_ID: "", SNAPDEFT_DIST_DIR: ".next/e2e", SNAPDEFT_DEV_AUTH: "1", NEXT_PUBLIC_SNAPDEFT_DEV_AUTH: "1", SUPER_ADMIN_EMAILS: "owner@example.test", SNAPDEFT_DEV_DATA_DIR: ".dev-data/e2e" },
  },
});
