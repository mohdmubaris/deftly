import { describe, expect, it } from "vitest";
import { buildWifiPayload } from "@/lib/utils/wifi";
import { buildEmail, buildPhone, buildSms, buildVCard, codesToCsv, colourWarning, contrastRatio, escapeVCard, normalizeUrl, parsePayload, parseVCard } from "./payloads";
import { logoBox, matrixPath, toSvg } from "./render";

describe("vCard", () => {
  it("escapes special characters", () => {
    expect(escapeVCard("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });
  it("builds a 3.0 card and round-trips through the parser", () => {
    const v = buildVCard({ firstName: "Sara", lastName: "Al Amiri", org: "Snapdeft, LLC", phone: "+971 50 123 4567", email: "sara@example.com" });
    expect(v.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(v).toContain("N:Al Amiri;Sara;;;");
    expect(v).toContain("ORG:Snapdeft\\, LLC");
    const c = parseVCard(v);
    expect(c.name).toBe("Sara Al Amiri");
    expect(c.org).toBe("Snapdeft, LLC");
    expect(c.phones).toEqual(["+971 50 123 4567"]);
  });
  it("requires a name", () => {
    expect(() => buildVCard({ firstName: " ", lastName: "" })).toThrow();
  });
});

describe("builders", () => {
  it("normalizes urls", () => {
    expect(normalizeUrl("snapdeft.com")).toBe("https://snapdeft.com");
    expect(normalizeUrl("http://x.y")).toBe("http://x.y");
  });
  it("builds email/phone/sms", () => {
    expect(buildEmail("a@b.co", "Hi there", "x")).toBe("mailto:a@b.co?subject=Hi%20there&body=x");
    expect(buildPhone("+971 (50) 123")).toBe("tel:+97150123");
    expect(buildSms("050 1", "hey")).toBe("SMSTO:0501:hey");
  });
});

describe("parsePayload", () => {
  it("detects kinds", () => {
    expect(parsePayload("https://snapdeft.com")).toEqual({ kind: "url", url: "https://snapdeft.com", secure: true });
    expect(parsePayload("http://x.co").kind === "url" && (parsePayload("http://x.co") as { secure: boolean }).secure).toBe(false);
    expect(parsePayload("6291041500213")).toEqual({ kind: "product", code: "6291041500213" });
    expect(parsePayload("1234567890123").kind).toBe("text");
    expect(parsePayload("tel:+123")).toEqual({ kind: "phone", number: "+123" });
    expect(parsePayload("SMSTO:123:hello")).toEqual({ kind: "sms", number: "123", message: "hello" });
    expect(parsePayload("mailto:a@b.co?subject=Hi")).toMatchObject({ kind: "email", to: "a@b.co", subject: "Hi" });
    expect(parsePayload("MECARD:N:Doe,John;TEL:123;;")).toMatchObject({ kind: "contact", contact: { name: "John Doe", phones: ["123"] } });
  });
  it("parses Wi-Fi with escaped characters", () => {
    const p = parsePayload(buildWifiPayload({ ssid: "Cafe;Net", password: "p:ss,word", security: "WPA" }));
    expect(p).toMatchObject({ kind: "wifi", wifi: { ssid: "Cafe;Net", password: "p:ss,word", security: "WPA" } });
  });
});

describe("csv + colours", () => {
  it("quotes and neutralises formulas", () => {
    const csv = codesToCsv([{ createdAt: 0, kind: "Text", format: "qr_code", text: '=HYPERLINK("x")', note: 'say "hi"' }]);
    expect(csv.split("\r\n")[1]).toBe('"1970-01-01T00:00:00.000Z","Text","qr_code","\'=HYPERLINK(""x"")","say ""hi"""');
  });
  it("computes contrast and warnings", () => {
    expect(Math.round(contrastRatio("#000000", "#ffffff"))).toBe(21);
    expect(colourWarning("#000000", "#ffffff")).toBeNull();
    expect(colourWarning("#dddddd", "#ffffff")).toMatch(/Low contrast/);
    expect(colourWarning("#ffffff", "#000000")).toMatch(/Light-on-dark/);
  });
});

describe("render", () => {
  const m = { size: 21, get: (r: number, c: number) => (r + c) % 2 === 0 };
  it("skips modules under the logo", () => {
    const box = logoBox(21, 4);
    expect(matrixPath(m, 4, box).length).toBeLessThan(matrixPath(m, 4).length);
  });
  it("produces an svg", () => {
    const svg = toSvg(m, { fg: "#000", bg: "#fff", px: 512, logo: { href: "data:image/png;base64,x" } });
    expect(svg).toMatch(/^<svg[^>]+viewBox="0 0 29 29"/);
    expect(svg).toContain("<image");
  });
});
