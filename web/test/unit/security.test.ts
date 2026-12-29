import { beforeEach, describe, expect, it, vi } from "vitest";
import { limitBody, readJson } from "@/lib/server/http";
import { readUpload } from "@/lib/server/upload";
import { allow } from "@/lib/server/rate-limit";

const user = { uid: "u1", email: "a@b.test", emailVerified: false };
vi.mock("@/lib/server/auth", () => ({ requireUser: vi.fn(async () => ({ ...user })) }));

const chunked = (bytes: number) =>
  new Request("http://x/", {
    method: "POST",
    duplex: "half",
    body: new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes; i += 1000) c.enqueue(new Uint8Array(1000).fill(32));
        c.close();
      },
    }),
  } as RequestInit);

describe("security regressions", () => {
  beforeEach(() => {
    user.emailVerified = false;
  });

  it("caps bodies that don't declare a length", async () => {
    await expect(readJson(chunked(50_000), 10_000)).rejects.toMatchObject({ code: "payload_too_large" });
    await expect(limitBody(chunked(5_000), 10_000).text()).resolves.toHaveLength(5_000);
  });

  it("caps uploads, and still reads good ones", async () => {
    const make = (n: number) => {
      const f = new FormData();
      f.set("image", new File([new Uint8Array(n)], "a.png", { type: "image/png" }));
      return new Request("http://x/", { method: "POST", body: f });
    };
    const big = chunked(1_500_000);
    big.headers.set("content-type", "multipart/form-data; boundary=x");
    await expect(readUpload(big, "image", 1, /^image\//)).rejects.toMatchObject({ code: "payload_too_large" });
    expect((await readUpload(make(1000), "image", 1, /^image\//)).file.size).toBe(1000);
  });

  it("won't add a passkey to an unverified email", async () => {
    const { POST } = await import("@/app/api/v1/passkeys/register/options/route");
    const req = () => new Request("http://localhost/api", { method: "POST" });
    const res = await POST(req(), undefined);
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("email_not_verified");
    user.emailVerified = true;
    expect((await POST(req(), undefined)).status).toBe(200);
  }, 30_000);

  it("only removes devices of the same account", async () => {
    const { getStore } = await import("@/lib/server/store");
    const { DELETE } = await import("@/app/api/v1/devices/route");
    const token = "t".repeat(40);
    await getStore().putDevice({ token, platform: "web", uid: "someone-else", updatedAt: "" } as never);
    await DELETE(new Request("http://localhost/api", { method: "DELETE", body: JSON.stringify({ token }) }), undefined);
    expect(await getStore().listDevicesForUser("someone-else")).toHaveLength(1);
  });

  it("ignores sandbox purchases once live", async () => {
    const { getBillingConfig, saveBillingConfig } = await import("@/lib/server/billing/config");
    const { handlePaddleEvent } = await import("@/lib/server/billing/paddle");
    const { getStore } = await import("@/lib/server/store");
    const cfg = await getBillingConfig();
    const price = "pri_testcredits0000000000000000";
    const event = (id: string, mode: "test" | "live") => ({
      event_id: id, event_type: "transaction.completed", occurred_at: "", mode,
      data: { id: `txn_${id}`, custom_data: { uid: "buyer" }, items: [{ price: { id: price } }] },
    });
    const paddle = { ...cfg.paddle, test: { ...cfg.paddle.test, credits: price }, live: { ...cfg.paddle.live, credits: price } };
    await saveBillingConfig({ ...cfg, mode: "live", paddle });
    await handlePaddleEvent(event("a", "test"));
    expect(await getStore().getBonusCredits("buyer")).toBe(0);
    await handlePaddleEvent(event("b", "live"));
    expect(await getStore().getBonusCredits("buyer")).toBeGreaterThan(0);
  });

  it("records transcription time past the limit", async () => {
    const { chargeOverage, utcDay } = await import("@/lib/server/quota");
    const { getSettings } = await import("@/lib/server/settings");
    const { getStore } = await import("@/lib/server/store");
    const settings = await getSettings();
    await chargeOverage({ uid: "long", email: null, emailVerified: true }, settings, settings.limits.aiRequestsPerDay + 7);
    expect(await getStore().getUsage("long", utcDay())).toBe(settings.limits.aiRequestsPerDay + 7);
  });

  it("keeps limits when the table fills up", () => {
    for (let i = 0; i < 50_100; i++) allow(`fill:${i}`, 1, 60_000);
    expect(allow("fill:50099", 1, 60_000)).toBe(false);
  });
});

describe("setup problems", () => {
  it("are never explained to customers, only to the dashboard", async () => {
    const { ApiError, route, UNAVAILABLE } = await import("@/lib/server/http");
    const failing = route(async () => {
      throw new ApiError("provider_not_configured", "The Anthropic key was rejected.");
    });
    const message = async (path: string) => ((await (await failing(new Request(`https://x.test${path}`), {})).json()) as { error: { message: string } }).error.message;
    expect(await message("/api/v1/ai/ocr")).toBe(UNAVAILABLE);
    expect(await message("/api/admin/billing")).toContain("Anthropic");
  });
});
