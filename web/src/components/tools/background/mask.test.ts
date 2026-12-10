import { describe, expect, it } from "vitest";
import {
  alphaToRgba,
  boundsOf,
  boxBlur,
  coverage,
  excludedClassIndices,
  featherRadius,
  foregroundFromExcluded,
  meanAround,
  orientToPoint,
  refineAlpha,
  scaleBounds,
  smoothstepMask,
} from "./mask";

const VOC = ["background", "aeroplane", "bicycle", "bird", "boat", "bottle", "bus", "car", "cat", "chair", "cow", "diningtable", "dog", "horse", "motorbike", "person", "pottedplant", "sheep", "sofa", "train", "tv"];

describe("excludedClassIndices", () => {
  it("drops background and dining table from the VOC label map", () => {
    expect(excludedClassIndices(VOC, 21)).toEqual([0, 11]);
  });
  it("falls back to VOC indices when labels are missing", () => {
    expect(excludedClassIndices([], 21)).toEqual([0, 11]);
    expect(excludedClassIndices([], 2)).toEqual([0]);
  });
  it("ignores label indices beyond the mask count", () => {
    expect(excludedClassIndices(["person", "background"], 1)).toEqual([0]);
  });
});

describe("foregroundFromExcluded", () => {
  it("is 1 minus the excluded confidences, clamped", () => {
    const bg = [0.9, 0.1, 0.5, 0];
    const table = [0.2, 0.1, 0, 0];
    const fg = foregroundFromExcluded([bg, table], 4);
    expect(Array.from(fg).map((v) => +v.toFixed(2))).toEqual([0, 0.8, 0.5, 1]);
  });
});

describe("coverage", () => {
  it("counts pixels at or above the threshold", () => {
    expect(coverage([0, 0.5, 1, 0.2])).toBe(0.5);
    expect(coverage([])).toBe(0);
  });
});

describe("orientToPoint", () => {
  const w = 11;
  const h = 11;
  // A 5×5 blob in the middle (1) on a 0 background.
  const blob = new Float32Array(w * h).map((_, i) => (Math.abs((i % w) - 5) <= 2 && Math.abs(Math.floor(i / w) - 5) <= 2 ? 1 : 0));
  it("keeps a mask whose point is on the subject", () => {
    expect(orientToPoint(blob, w, h, 0.5, 0.5)).toBe(blob);
  });
  it("inverts a mask whose point lands on background", () => {
    const inverted = blob.map((v) => 1 - v);
    const fixed = orientToPoint(inverted, w, h, 0.5, 0.5);
    expect(meanAround(fixed, w, h, 0.5, 0.5, 0)).toBe(1);
    expect(fixed[0]).toBe(0);
  });
});

describe("smoothstepMask", () => {
  it("clamps outside the ramp and is symmetric in the middle", () => {
    const out = smoothstepMask([0, 0.3, 0.5, 0.7, 1], 0.3, 0.7);
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(0);
    expect(out[2]).toBeCloseTo(0.5);
    expect(out[3]).toBe(1);
    expect(out[4]).toBe(1);
  });
});

describe("boxBlur", () => {
  it("is a no-op for radius 0", () => {
    expect(Array.from(boxBlur([0, 1, 0], 3, 1, 0))).toEqual([0, 1, 0]);
  });
  it("spreads a hard edge and preserves flat areas", () => {
    const w = 6;
    const h = 3;
    const step = new Float32Array(w * h).map((_, i) => (i % w >= 3 ? 1 : 0));
    const out = boxBlur(step, w, h, 1);
    expect(out[0]).toBeCloseTo(0);
    expect(out[5]).toBeCloseTo(1);
    expect(out[2]).toBeCloseTo(1 / 3);
    expect(out[3]).toBeCloseTo(2 / 3);
  });
  it("keeps the average of a uniform mask", () => {
    const out = boxBlur(new Float32Array(16).fill(0.4), 4, 4, 2);
    for (const v of out) expect(v).toBeCloseTo(0.4);
  });
});

describe("refineAlpha / featherRadius", () => {
  it("feathers by roughly 0.3% of the long edge", () => {
    expect(featherRadius(100, 50)).toBe(1);
    expect(featherRadius(1280, 720)).toBe(4);
  });
  it("returns values in 0..1", () => {
    const out = refineAlpha([0, 0.2, 0.6, 0.9, 1, 1], 3, 2);
    for (const v of out) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});

describe("alphaToRgba", () => {
  it("writes black pixels with the mask as alpha", () => {
    expect(Array.from(alphaToRgba([0, 1, 0.5]))).toEqual([0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 128]);
  });
});

describe("boundsOf", () => {
  it("finds the tight box of a single-channel mask", () => {
    const w = 4;
    const m = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0];
    expect(boundsOf(m, w, 3, 0.5)).toEqual({ x: 1, y: 1, w: 2, h: 2 });
  });
  it("reads the alpha channel of RGBA bytes", () => {
    const rgba = new Uint8ClampedArray(2 * 2 * 4);
    rgba[3 * 4 + 3] = 255; // bottom-right pixel
    expect(boundsOf(rgba, 2, 2, 24, 4, 3)).toEqual({ x: 1, y: 1, w: 1, h: 1 });
  });
  it("returns null for an empty mask", () => {
    expect(boundsOf([0, 0, 0, 0], 2, 2, 0.5)).toBeNull();
  });
  it("scales back to full size", () => {
    expect(scaleBounds({ x: 1, y: 2, w: 3, h: 4 }, 2, 0.5)).toEqual({ x: 2, y: 1, w: 6, h: 2 });
  });
});
