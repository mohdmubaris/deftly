import { describe, expect, it } from "vitest";
import { GET as adminsGET, POST as adminsPOST, DELETE as adminsDELETE } from "@/app/api/admin/admins/route";
import { GET as auditGET } from "@/app/api/admin/audit/route";
import { GET as configGET, PUT as configPUT } from "@/app/api/admin/config/route";
import { DELETE as integrationsDELETE, GET as integrationsGET, PUT as integrationsPUT } from "@/app/api/admin/integrations/route";
import { POST as integrationsTestPOST } from "@/app/api/admin/integrations/test/route";
import { GET as adminMeGET } from "@/app/api/admin/me/route";
import { PATCH as usersPATCH } from "@/app/api/admin/users/route";
import { DELETE as meDELETE, GET as meGET } from "@/app/api/v1/me/route";
import { DEFAULT_SETTINGS, normalizeSettings } from "@/lib/config-schema";
import { mask, open, seal } from "@/lib/server/crypto";
import { devIssueSession, devSessionEmail, devSignIn, devSignUp } from "@/lib/server/dev-accounts";
import { DELETE as billingDELETE, GET as billingGET, PUT as billingPUT } from "@/app/api/admin/billing/route";
import { clientIp } from "@/lib/server/rate-limit";
import { consumeAiQuota } from "@/lib/server/quota";
import { getStore } from "@/lib/server/store";
import { addAdminSchema, notificationSchema, saveIntegrationSchema } from "@/lib/validation";

const OWNER = "owner@example.com";
const req = (path: string, email?: string, init: RequestInit = {}) =>
  new Request(`http://localhost${path}`, {
    ...init,
    headers: { ...(email ? { Authorization: `Bearer ${devIssueSession(email)}` } : {}), ...(init.body ? { "Content-Type": "application/json" } : {}) },
  });
const json = (body: unknown) => ({ method: "PUT", body: JSON.stringify(body) });
const ctx = undefined as never;

describe("crypto", () => {
  it("round-trips and hides secrets", () => {
    const s = seal("sk-ant-very-secret-1234");
    expect(JSON.stringify(s)).not.toContain("very-secret");
    expect(open(s)).toBe("sk-ant-very-secret-1234");
    expect(mask("sk-ant-very-secret-1234")).toBe("••••1234");
  });
  it("detects tampering", () => {
    const s = seal("hello world");
    const bad = { ...s, data: Buffer.from("tampered!!").toString("base64") };
    expect(() => open(bad)).toThrow();
  });
});

describe("settings & validation", () => {
  it("fills missing settings with defaults and rejects junk", () => {
    const s = normalizeSettings({ limits: { aiRequestsPerDay: 5 } });
    expect(s.limits.aiRequestsPerDay).toBe(5);
    expect(s.tools.scanner.enabled).toBe(DEFAULT_SETTINGS.tools.scanner.enabled);
    expect(normalizeSettings("nonsense")).toEqual(DEFAULT_SETTINGS);
  });
  it("validates admin inputs", () => {
    expect(addAdminSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
    expect(saveIntegrationSchema.safeParse({ id: "Bad ID!" }).success).toBe(false);
    expect(notificationSchema.safeParse({ title: "Hi", body: "There", audience: "all", deeplink: "javascript:alert(1)" }).success).toBe(false);
    expect(notificationSchema.safeParse({ title: "Hi", body: "There", audience: "ios", deeplink: "snapdeft://tool/qr" }).success).toBe(true);
  });
});

describe("admin access control", () => {
  it("requires sign-in", async () => {
    const res = await adminMeGET(req("/api/admin/me"), ctx);
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("unauthorized");
  });
  it("blocks people who aren't admins", async () => {
    const res = await adminMeGET(req("/api/admin/me", "stranger@example.com"), ctx);
    expect(res.status).toBe(403);
  });
  it("lets the owner in", async () => {
    const res = await adminMeGET(req("/api/admin/me", OWNER), ctx);
    expect(res.status).toBe(200);
    expect((await res.json()).role).toBe("owner");
  });
  it("lets owners grant and revoke access, and admins cannot grant", async () => {
    const add = await adminsPOST(req("/api/admin/admins", OWNER, { method: "POST", body: JSON.stringify({ email: "Helper@Example.com" }) }), ctx);
    expect(add.status).toBe(200);
    const helper = await adminMeGET(req("/api/admin/me", "helper@example.com"), ctx);
    expect((await helper.json()).role).toBe("admin");
    const byAdmin = await adminsPOST(req("/api/admin/admins", "helper@example.com", { method: "POST", body: JSON.stringify({ email: "x@example.com" }) }), ctx);
    expect(byAdmin.status).toBe(403);
    const list = await (await adminsGET(req("/api/admin/admins", OWNER), ctx)).json();
    expect(list.admins.find((a: { email: string }) => a.email === OWNER).removable).toBe(false);
    const removeOwner = await adminsDELETE(req(`/api/admin/admins?email=${OWNER}`, OWNER, { method: "DELETE" }), ctx);
    expect(removeOwner.status).toBeGreaterThanOrEqual(400);
    const remove = await adminsDELETE(req("/api/admin/admins?email=helper@example.com", OWNER, { method: "DELETE" }), ctx);
    expect(remove.status).toBe(200);
    expect((await adminMeGET(req("/api/admin/me", "helper@example.com"), ctx)).status).toBe(403);
  });
  it("records admin actions in the audit log", async () => {
    const res = await auditGET(req("/api/admin/audit", OWNER), ctx);
    const { entries } = await res.json();
    expect(entries.some((e: { action: string }) => e.action.startsWith("admin."))).toBe(true);
  });
});

describe("integrations", () => {
  it("stores keys encrypted and only returns a mask", async () => {
    const save = await integrationsPUT(req("/api/admin/integrations", OWNER, json({ id: "deepgram", secret: "dg-secret-value-9876" })), ctx);
    expect(save.status).toBe(200);
    const body = await (await integrationsGET(req("/api/admin/integrations", OWNER), ctx)).text();
    expect(body).not.toContain("dg-secret-value-9876");
    expect(body).toContain("9876");
    const stored = await getStore().getIntegration("deepgram");
    expect(JSON.stringify(stored)).not.toContain("dg-secret-value");
  });
  it("needs a key for a new integration", async () => {
    const res = await integrationsPUT(req("/api/admin/integrations", OWNER, json({ id: "photoroom" })), ctx);
    expect(res.status).toBe(400);
  });
});

describe("site settings", () => {
  it("rejects invalid settings and saves valid ones", async () => {
    const bad = await configPUT(req("/api/admin/config", OWNER, json({ ...DEFAULT_SETTINGS, limits: { ...DEFAULT_SETTINGS.limits, maxUploadMb: 999 } })), ctx);
    expect(bad.status).toBe(400);
    const good = await configPUT(req("/api/admin/config", OWNER, json({ ...DEFAULT_SETTINGS, banner: { enabled: true, text: "Hello", url: null } })), ctx);
    expect(good.status).toBe(200);
    const read = await (await configGET(req("/api/admin/config", OWNER), ctx)).json();
    expect(read.settings.banner.text).toBe("Hello");
    // transcription is on and Deepgram was connected above → effective
    expect(read.effectiveFeatures.transcription).toBe(true);
  });
});

describe("accounts & quotas", () => {
  it("counts AI usage per day and blocks over the limit", async () => {
    const user = { uid: "quota-user", email: "q@example.com", emailVerified: true };
    const settings = { ...DEFAULT_SETTINGS, limits: { ...DEFAULT_SETTINGS.limits, aiRequestsPerDay: 2 } };
    await consumeAiQuota(user, settings);
    await consumeAiQuota(user, settings);
    await expect(consumeAiQuota(user, settings)).rejects.toMatchObject({ code: "rate_limited" });
  });
  it("never limits owners", async () => {
    const owner = { uid: "owner-uid", email: OWNER, emailVerified: true };
    const settings = { ...DEFAULT_SETTINGS, limits: { ...DEFAULT_SETTINGS.limits, aiRequestsPerDay: 0 } };
    await expect(consumeAiQuota(owner, settings)).resolves.toBeTypeOf("function");
  });
  it("disabled users are signed out, and users can delete their account", async () => {
    const email = "leaver@example.com";
    const me = await (await meGET(req("/api/v1/me", email), ctx)).json();
    expect(me.email).toBe(email);
    expect(me.isAdmin).toBe(false);
    const disable = await usersPATCH(req("/api/admin/users", OWNER, { method: "PATCH", body: JSON.stringify({ uid: me.uid, disabled: true }) }), ctx);
    expect(disable.status).toBe(200);
    expect((await meGET(req("/api/v1/me", email), ctx)).status).toBe(401);
    await usersPATCH(req("/api/admin/users", OWNER, { method: "PATCH", body: JSON.stringify({ uid: me.uid, disabled: false }) }), ctx);
    const del = await meDELETE(req("/api/v1/me", email, { method: "DELETE" }), ctx);
    expect(del.status).toBe(200);
  });
});

describe("local sign-in", () => {
  it("needs the right password and never accepts a bare email token", async () => {
    expect(devSignUp("pw@example.com", "correct-horse-1", "Pat").ok).toBe(true);
    expect(devSignUp("pw@example.com", "another-pass-2", "Pat")).toEqual({ ok: false, reason: "exists" });
    expect(devSignIn("pw@example.com", "wrong")).toEqual({ ok: false, reason: "invalid" });
    const ok = devSignIn("pw@example.com", "correct-horse-1");
    expect(ok.ok && devSessionEmail(ok.token)).toBe("pw@example.com");
    const forged = await meGET(new Request("http://localhost/api/v1/me", { headers: { Authorization: "Bearer dev:pw@example.com" } }), ctx);
    expect(forged.status).not.toBe(200);
  });
});

describe("client address", () => {
  it("ignores addresses the caller made up", () => {
    const r = (xf: string) => new Request("http://localhost/", { headers: { "x-forwarded-for": xf } });
    // Through Firebase Hosting: skip the one Google proxy, but never further, so a made-up address can't win.
    expect(clientIp(r("6.6.6.6, 203.0.113.9, 66.249.93.225"))).toBe("203.0.113.9");
    expect(clientIp(r("6.6.6.6, 66.249.93.1, 66.249.93.225"))).toBe("66.249.93.1");
    expect(clientIp(r("203.0.113.9,142.250.32.99"))).toBe("203.0.113.9");
    expect(clientIp(r("66.249.93.225"))).toBe("66.249.93.225");
    expect(clientIp(r("1.1.1.1, 203.0.113.9"))).toBe("203.0.113.9");
    expect(clientIp(r("203.0.113.9"))).toBe("203.0.113.9");
  });
});

describe("payment keys", () => {
  it("saves one key on its own and only ever returns it masked", async () => {
    const key = "sk_test_" + "0".repeat(20) + "4321";
    const res = await billingPUT(req("/api/admin/billing", OWNER, json({ secrets: { "stripe-secret-test": key } })), ctx);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("••••4321");
    expect(text).not.toContain(key);
  });
  it("is owner-only, on every route that can reach prices or payment keys", async () => {
    const helper = "pay-helper@example.com";
    await adminsPOST(req("/api/admin/admins", OWNER, { method: "POST", body: JSON.stringify({ email: helper }) }), ctx);
    const secret = "sk_test_" + "0".repeat(20) + "9999";
    const id = "stripe-secret-test";
    const before = JSON.stringify(await getStore().getIntegration(id));
    const { settings } = await (await configGET(req("/api/admin/config", helper), ctx)).json();
    const cheaper = structuredClone(settings);
    cheaper.plans.pro.monthly = 0.01;
    const blocked = await Promise.all([
      billingGET(req("/api/admin/billing", helper), ctx),
      billingPUT(req("/api/admin/billing", helper, json({ purchasesEnabled: true })), ctx),
      billingDELETE(req(`/api/admin/billing?id=${id}`, helper, { method: "DELETE" }), ctx),
      integrationsPUT(req("/api/admin/integrations", helper, json({ id, secret })), ctx),
      integrationsDELETE(req(`/api/admin/integrations?id=${id}`, helper, { method: "DELETE" }), ctx),
      integrationsTestPOST(req("/api/admin/integrations/test", helper, { method: "POST", body: JSON.stringify({ id }) }), ctx),
      configPUT(req("/api/admin/config", helper, json(cheaper)), ctx),
    ]);
    expect(blocked.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403, 403]);
    expect(JSON.stringify(await getStore().getIntegration(id))).toBe(before);
    // Everything else an added admin does still works.
    const text = await configPUT(req("/api/admin/config", helper, json({ ...settings, banner: { enabled: true, text: "Hi", url: null } })), ctx);
    expect(text.status).toBe(200);
    expect((await configPUT(req("/api/admin/config", OWNER, json(cheaper)), ctx)).status).toBe(200);
  });
});
