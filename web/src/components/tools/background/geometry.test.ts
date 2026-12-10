import { describe, expect, it } from "vitest";
import {
  aiSizeFor,
  containRect,
  coverRect,
  fitWithin,
  MAX_SIDE,
  outputDims,
  outputName,
  placeSubject,
  remoteAcceptsType,
  remoteMaxBytes,
  resultKind,
  uniqueNames,
} from "./geometry";

describe("fitWithin", () => {
  it("scales the long edge down and never up", () => {
    expect(fitWithin(8000, 6000, 4096)).toEqual({ w: 4096, h: 3072 });
    expect(fitWithin(640, 480, 4096)).toEqual({ w: 640, h: 480 });
  });
});

describe("outputDims", () => {
  it("returns fixed squares for the presets", () => {
    expect(outputDims("1080", "keep", 4000, 3000)).toEqual({ w: 1080, h: 1080 });
    expect(outputDims("2000", "product", 400, 300)).toEqual({ w: 2000, h: 2000 });
  });
  it("keeps the photo size for Original", () => {
    expect(outputDims("original", "keep", 1200, 800)).toEqual({ w: 1200, h: 800 });
  });
  it("makes Original product shots square on the long edge (capped)", () => {
    expect(outputDims("original", "product", 1200, 800)).toEqual({ w: 1200, h: 1200 });
    expect(outputDims("original", "product", 9000, 100).w).toBe(MAX_SIDE);
  });
});

describe("contain / cover", () => {
  it("contains a landscape photo in a square with letterboxing", () => {
    expect(containRect(200, 100, 100, 100)).toEqual({ x: 0, y: 25, w: 100, h: 50 });
  });
  it("covers a square with a landscape photo, cropping the sides", () => {
    expect(coverRect(200, 100, 100, 100)).toEqual({ x: -50, y: 0, w: 200, h: 100 });
  });
});

describe("placeSubject", () => {
  it("keeps framing when layout is keep", () => {
    expect(placeSubject("keep", 400, 200, 400, 200, null)).toEqual({ x: 0, y: 0, scale: 1, shadow: null });
  });
  it("centres the subject box inside the padded square for product shots", () => {
    const b = { x: 100, y: 50, w: 200, h: 100 };
    const p = placeSubject("product", 400, 200, 1000, 1000, b, 0.1);
    // Fits 800 px wide: scale 4, subject 800×400, centred.
    expect(p.scale).toBe(4);
    const left = p.x + b.x * p.scale;
    const top = p.y + b.y * p.scale;
    expect(left).toBeCloseTo(100);
    expect(top).toBeCloseTo(300);
    expect(left + b.w * p.scale).toBeCloseTo(900);
    expect(p.shadow).not.toBeNull();
    expect(p.shadow!.cx).toBeCloseTo(500);
    expect(p.shadow!.cy).toBeGreaterThan(top + 350);
    expect(p.shadow!.rx).toBeGreaterThan(300);
  });
  it("falls back to framing when no subject was found", () => {
    expect(placeSubject("product", 100, 100, 200, 200, null).shadow).toBeNull();
  });
});

describe("aiSizeFor", () => {
  it("picks the closest generate size", () => {
    expect(aiSizeFor(1000, 1000)).toBe("1024x1024");
    expect(aiSizeFor(1920, 1080)).toBe("1536x1024");
    expect(aiSizeFor(1080, 1920)).toBe("1024x1536");
  });
});

describe("naming", () => {
  it("describes the result in the file name", () => {
    expect(resultKind("keep", "transparent")).toBe("cutout");
    expect(resultKind("product", "color")).toBe("product");
    expect(resultKind("keep", "blur")).toBe("background");
    expect(resultKind("product", "ai")).toBe("ai-background");
    expect(outputName("Shoe photo.JPG", "product", "png")).toBe("Shoe photo-product.png");
    expect(outputName("a/b:c.webp", "cutout", "jpg")).toBe("a-b-c-cutout.jpg");
    expect(outputName(".png", "cutout", "png")).toBe("photo-cutout.png");
  });
  it("de-duplicates names for zips", () => {
    expect(uniqueNames(["a.png", "A.png", "b.png", "a.png"])).toEqual(["a.png", "A (2).png", "b.png", "a (3).png"]);
  });
});

describe("remote limits", () => {
  it("caps at the endpoint's 12 MB even if the admin allows more", () => {
    expect(remoteMaxBytes(25)).toBe(12 * 1024 * 1024);
    expect(remoteMaxBytes(5)).toBe(5 * 1024 * 1024);
  });
  it("accepts only JPEG, PNG and WebP", () => {
    expect(remoteAcceptsType("image/jpeg")).toBe(true);
    expect(remoteAcceptsType("image/webp")).toBe(true);
    expect(remoteAcceptsType("image/heic")).toBe(false);
  });
});
