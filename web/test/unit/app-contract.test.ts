import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { collectSchema } from "@/lib/server/analytics/aggregate";
import { appAccountTokenFor } from "@/lib/server/billing/apple";
import { tasksRequestSchema } from "@/lib/notes-tasks";

/** What the Android and iOS apps send. The same values are pinned in their own test suites. */
describe("app contract", () => {
  it("derives the store account id the apps attach to purchases", () => {
    expect(appAccountTokenFor("user_123")).toBe("aabb3757-de12-5e61-95e9-486c232feaf8");
  });
  it("accepts the apps' usage events", () => {
    for (const platform of ["android", "ios"])
      expect(collectSchema.safeParse({ sid: "abcdefgh", events: [{ type: "tool_open", tool: "notes", newSession: true }], platform, appVersion: "1.0.0" }).success).toBe(true);
  });
  it("reads the apps' time zone", () => {
    expect(tasksRequestSchema.parse({ text: "Call Sam", timeZone: "Asia/Dubai", now: "2026-12-29T08:00:00Z", locale: "en" }).timeZone).toBe("Asia/Dubai");
  });
});
