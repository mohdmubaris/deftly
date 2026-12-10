import { describe, expect, it } from "vitest";
import { fitToBudget, scaleToMaxEdge } from "./budget";
import { compressedName, explainDiscard, kindOf, queueProgress, uniqueNames } from "./logic";

// Fake encoder: size grows with quality and area.
const fake = (base: number) => async (q: number, s: number) => ({ size: Math.round(base * (0.2 + q) * s * s) });

describe("fitToBudget", () => {
  it("returns max quality when it already fits", async () => {
    const r = await fitToBudget(fake(1000), 10_000);
    expect(r).toMatchObject({ fits: true, quality: 0.92, scale: 1, attempts: 1 });
  });
  it("binary-searches the highest quality under the budget", async () => {
    const r = await fitToBudget(fake(1000), 800);
    expect(r.fits).toBe(true);
    expect(r.scale).toBe(1);
    expect(r.result.size).toBeLessThanOrEqual(800);
    expect(r.quality).toBeGreaterThan(0.5);
  });
  it("drops resolution when the lowest quality is too big", async () => {
    const r = await fitToBudget(fake(1000), 300);
    expect(r.fits).toBe(true);
    expect(r.scale).toBeLessThan(1);
    expect(r.result.size).toBeLessThanOrEqual(300);
  });
  it("reports the smallest attempt when nothing fits", async () => {
    const r = await fitToBudget(fake(1000), 1, { scales: [1, 0.5] });
    expect(r.fits).toBe(false);
    expect(r.scale).toBe(0.5);
  });
  it("can be cancelled", async () => {
    const c = new AbortController();
    c.abort();
    await expect(fitToBudget(fake(10), 1, { signal: c.signal })).rejects.toThrow("Cancelled");
  });
  it("scales to a max edge without upscaling", () => {
    expect(scaleToMaxEdge(4000, 3000, 2000)).toEqual({ w: 2000, h: 1500, scale: 0.5 });
    expect(scaleToMaxEdge(100, 50, 2000)).toEqual({ w: 100, h: 50, scale: 1 });
  });
});

describe("compressor logic", () => {
  it("detects kinds", () => {
    expect(kindOf({ name: "a.MOV", type: "" })).toBe("video");
    expect(kindOf({ name: "a.pdf", type: "" })).toBe("pdf");
    expect(kindOf({ name: "a", type: "image/heic" })).toBe("image");
    expect(kindOf({ name: "a.zip", type: "application/zip" })).toBeNull();
  });
  it("names outputs", () => {
    expect(compressedName("holiday.MOV", "mp4")).toBe("holiday (compressed).mp4");
    expect(uniqueNames(["a.jpg", "A.jpg", "b.pdf", "a.jpg"])).toEqual(["a.jpg", "A (2).jpg", "b.pdf", "a (3).jpg"]);
  });
  it("explains codec problems and queue progress", () => {
    expect(explainDiscard("undecodable_source_codec", "video")).toMatch(/decode/);
    expect(queueProgress(1, 0.5, 4)).toBe(0.375);
    expect(queueProgress(0, 0, 0)).toBe(0);
  });
});
