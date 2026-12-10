import { describe, expect, it } from "vitest";
import { inkOn, isAccentId, isHexColor, luminance } from "@/lib/accent";
import { isValidGtin, retailFormat, toEan13 } from "@/lib/utils/barcode";
import { MB, planVideo, targetBytesFor } from "@/lib/utils/compression";
import { formatBytes, formatDuration, replaceExtension, safeFileName, savedPercent } from "@/lib/utils/format";
import { computeResize, IMAGE_PRESETS, mmToPx } from "@/lib/utils/image-presets";
import { assemblePdfText } from "@/lib/utils/pdf-text";
import { buildWifiPayload, escapeWifiValue, parseWifiPayload } from "@/lib/utils/wifi";

describe("wifi QR payloads", () => {
  it("escapes special characters", () => {
    expect(escapeWifiValue(String.raw`a;b,c:d\e"f`)).toBe(String.raw`a\;b\,c\:d\\e\"f`);
  });
  it("builds a WPA payload and parses it back", () => {
    const p = buildWifiPayload({ ssid: "Home;Net", password: "pa:ss,word", security: "WPA", hidden: true });
    expect(p.startsWith("WIFI:")).toBe(true);
    expect(p.endsWith(";;")).toBe(true);
    expect(parseWifiPayload(p)).toMatchObject({ ssid: "Home;Net", password: "pa:ss,word", security: "WPA", hidden: true });
  });
  it("rejects a too-short WPA password", () => {
    expect(() => buildWifiPayload({ ssid: "x", password: "short", security: "WPA" })).toThrow();
  });
  it("supports open networks", () => {
    expect(parseWifiPayload(buildWifiPayload({ ssid: "Cafe", security: "nopass" }))).toMatchObject({ ssid: "Cafe", security: "nopass" });
  });
  it("returns null for non-wifi text", () => {
    expect(parseWifiPayload("https://example.com")).toBeNull();
  });
});

describe("barcodes", () => {
  it("validates GTIN check digits", () => {
    expect(isValidGtin("4006381333931")).toBe(true); // EAN-13
    expect(isValidGtin("4006381333932")).toBe(false);
    expect(isValidGtin("96385074")).toBe(true); // EAN-8
    expect(isValidGtin("036000291452")).toBe(true); // UPC-A
    expect(isValidGtin("abc")).toBe(false);
  });
  it("detects retail formats and converts UPC-A to EAN-13", () => {
    expect(retailFormat("036000291452")).toBe("upca");
    expect(retailFormat("4006381333931")).toBe("ean13");
    expect(toEan13("036000291452")).toBe("0036000291452");
  });
});

describe("compression planning", () => {
  it("leaves a safety margin under hard limits", () => {
    expect(targetBytesFor("whatsapp", 100 * MB)).toBeLessThan(16 * MB);
    expect(targetBytesFor("email", 100 * MB)).toBeLessThan(25 * MB);
    expect(targetBytesFor("small", 10 * MB)).toBeLessThan(10 * MB);
  });
  it("fits video + audio into the budget", () => {
    const target = targetBytesFor("whatsapp", 200 * MB);
    const plan = planVideo(120, target, 1920, 1080);
    const bytes = ((plan.videoBitrate + plan.audioBitrate) * 120) / 8;
    expect(bytes).toBeLessThanOrEqual(target);
    expect(plan.feasible).toBe(true);
  });
  it("keeps the source resolution when the budget allows it", () => {
    const plan = planVideo(10, 16 * MB, 1920, 1080);
    expect(plan.width).toBeUndefined();
  });
  it("lowers resolution for long videos and keeps an even width", () => {
    const plan = planVideo(600, 16 * MB, 1920, 1080);
    expect(plan.width).toBeDefined();
    expect(plan.width! % 2).toBe(0);
    expect(plan.width!).toBeLessThan(1920);
  });
  it("flags impossible targets", () => {
    expect(planVideo(3600, 1 * MB, 1920, 1080).feasible).toBe(false);
  });
});

describe("formatting", () => {
  it("formats bytes and durations", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toMatch(/1\.5 KB/);
    expect(formatBytes(16 * MB)).toMatch(/16(\.0)? MB/);
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3725)).toBe("1:02:05");
  });
  it("computes savings and safe names", () => {
    expect(savedPercent(100, 25)).toBe(75);
    expect(savedPercent(100, 120)).toBeLessThanOrEqual(0);
    expect(safeFileName('a/b:c*?"<>|.pdf')).not.toMatch(/[/:*?"<>|]/);
    expect(replaceExtension("photo.heic", "jpg")).toBe("photo.jpg");
  });
});

describe("image presets", () => {
  it("converts millimetres at 300 dpi", () => {
    expect(mmToPx(35)).toBe(413);
    expect(mmToPx(45)).toBe(531);
  });
  it("cover-crops to the exact preset size", () => {
    const ig = IMAGE_PRESETS.find((p) => p.id === "ig-post")!;
    const r = computeResize(4000, 3000, ig);
    expect([r.dw, r.dh]).toEqual([1080, 1080]);
    expect(r.sw / r.sh).toBeCloseTo(1);
  });
});

describe("PDF text assembly", () => {
  it("adds page markers and truncates by budget", () => {
    const r = assemblePdfText(["alpha", "beta", "gamma".repeat(100)], 40);
    expect(r.text).toContain("[Page 1]");
    expect(r.truncated).toBe(true);
    expect(r.pagesIncluded).toBeGreaterThanOrEqual(1);
  });
});

describe("theme colours", () => {
  it("validates accents and custom colours", () => {
    expect(isAccentId("crimson")).toBe(true);
    expect(isAccentId("custom")).toBe(true);
    expect(isAccentId("lime")).toBe(false);
    expect(isHexColor("#E5243B")).toBe(true);
    expect(isHexColor("red")).toBe(false);
  });
  it("picks readable text on any accent", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#FFFFFF")).toBeCloseTo(1);
    expect(inkOn("#E5243B")).toBe("#FFFFFF");
    expect(inkOn("#FFE066")).toBe("#0B0B0C");
  });
});
