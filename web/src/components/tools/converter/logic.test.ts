import { describe, expect, it } from "vitest";
import { IMAGE_PRESETS } from "@/lib/utils/image-presets";
import { extForMime, isHeic, normalizeHex, planCanvas } from "./logic";

const preset = (id: string) => IMAGE_PRESETS.find((p) => p.id === id)!;

describe("planCanvas", () => {
  it("keeps the original size", () => {
    expect(planCanvas(4000, 3000, preset("original"), "cover")).toMatchObject({ cw: 4000, ch: 3000, dw: 4000, padded: false });
  });
  it("shrinks max-size presets without enlarging", () => {
    expect(planCanvas(4000, 3000, preset("hd"), "cover")).toMatchObject({ cw: 1920, ch: 1440 });
    expect(planCanvas(800, 600, preset("hd"), "contain")).toMatchObject({ cw: 800, ch: 600 });
  });
  it("crops the centre for cover", () => {
    const p = planCanvas(4000, 3000, preset("ig-post"), "cover");
    expect(p).toMatchObject({ cw: 1080, ch: 1080, sx: 500, sw: 3000, sh: 3000, padded: false });
  });
  it("pads for contain", () => {
    const p = planCanvas(4000, 2000, preset("ig-post"), "contain");
    expect(p).toMatchObject({ cw: 1080, ch: 1080, dw: 1080, dh: 540, dx: 0, dy: 270, padded: true });
  });
  it("passport photo is 413 × 531 px", () => {
    expect(planCanvas(3000, 4000, preset("passport"), "cover")).toMatchObject({ cw: 413, ch: 531 });
  });
});

describe("helpers", () => {
  it("detects HEIC and extensions", () => {
    expect(isHeic({ name: "IMG_1.HEIC", type: "" })).toBe(true);
    expect(isHeic({ name: "x", type: "image/heif" })).toBe(true);
    expect(isHeic({ name: "x.jpg", type: "image/jpeg" })).toBe(false);
    expect(extForMime("image/webp")).toBe("webp");
    expect(extForMime("image/jpeg")).toBe("jpg");
  });
  it("normalizes colours", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("red")).toBe("#ffffff");
  });
});
