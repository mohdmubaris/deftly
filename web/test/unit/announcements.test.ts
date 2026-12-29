import { describe, expect, it } from "vitest";
import { publicAnnouncements, webLink } from "@/lib/server/announcements";
import type { NotificationRecord } from "@/lib/server/store/types";

const now = Date.parse("2026-12-29T12:00:00Z");
const rec = (o: Partial<NotificationRecord>): NotificationRecord => ({ id: "1", at: "2026-12-29T10:00:00Z", by: "owner@example.test", title: "T", body: "B", audience: "all", status: "sent", ...o });

describe("website bell", () => {
  it("opens app links on the website and drops unknown ones", () => {
    expect(webLink("snapdeft://tool/qr")).toBe("/tools/qr-barcode");
    expect(webLink("snapdeft://library")).toBe("/library");
    expect(webLink("https://example.com/a")).toBe("https://example.com/a");
    expect(webLink("snapdeft://tool/nope")).toBeNull();
    expect(webLink("javascript:alert(1)")).toBeNull();
    expect(webLink(null)).toBeNull();
  });
  it("only shows recent, delivered messages for everyone, without the sender", () => {
    const list = publicAnnouncements([rec({}), rec({ audience: "ios" }), rec({ revokedAt: "2026-12-29T11:00:00Z" }), rec({ status: "failed", error: "secret detail" }), rec({ at: "2026-09-01T00:00:00Z" })], now);
    expect(list).toEqual([{ id: "1", title: "T", body: "B", at: "2026-12-29T10:00:00Z", href: null }]);
  });
});
