import { describe, expect, it } from "vitest";
import { MAX_BATCH, poolSize, runPool, takeUpTo } from "@/lib/utils/pool";
import { cropPixels, outputSize, pdfPlacement, renameOutput, resizePlan, watermarkAnchor } from "./edit";
import { detectFormat, parsePageRange, sizeSvg, sniffFormat, svgRasterSize } from "./formats";
import { encodeGif, findJpegExif, insertJpegExif, lzwEncode, quantize, readIcoDirectory, resetExifOrientation, writeBmp, writeIco } from "./writers";

const bytes = (...v: (number | string)[]) => Uint8Array.from(v.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

describe("format detection", () => {
  it("sniffs magic numbers", () => {
    expect(sniffFormat(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniffFormat(bytes(0x89, "PNG", 13, 10, 26, 10))).toBe("png");
    expect(sniffFormat(bytes("GIF89a"))).toBe("gif");
    expect(sniffFormat(bytes("RIFF", 0, 0, 0, 0, "WEBP"))).toBe("webp");
    expect(sniffFormat(bytes("%PDF-1.7"))).toBe("pdf");
    expect(sniffFormat(bytes("II", 42, 0))).toBe("tiff");
    expect(sniffFormat(bytes("MM", 0, 42))).toBe("tiff");
    expect(sniffFormat(bytes(0, 0, 1, 0, 1, 0))).toBe("ico");
    expect(sniffFormat(bytes("BM", ...new Array(20).fill(0)))).toBe("bmp");
    expect(sniffFormat(bytes(0, 0, 0, 24, "ftyp", "avif", 0, 0, 0, 0, "mif1", "miaf"))).toBe("avif");
    expect(sniffFormat(bytes(0, 0, 0, 24, "ftyp", "heic", 0, 0, 0, 0, "mif1", "heic"))).toBe("heic");
    expect(sniffFormat(bytes(0, 0, 0, 24, "ftyp", "mif1", 0, 0, 0, 0, "mif1", "avif"))).toBe("avif");
    expect(sniffFormat(bytes('<?xml version="1.0"?>\n<svg xmlns="x">'))).toBe("svg");
    expect(sniffFormat(bytes("hello"))).toBeNull();
  });
  it("falls back to MIME type and extension", () => {
    expect(detectFormat({ name: "a.HEIC", type: "" })).toBe("heic");
    expect(detectFormat({ name: "a", type: "image/tiff" })).toBe("tiff");
    expect(detectFormat({ name: "scan.tif", type: "" })).toBe("tiff");
    expect(detectFormat({ name: "x.txt", type: "text/plain" })).toBeNull();
    // Bytes win over a wrong extension.
    expect(detectFormat({ name: "photo.jpg", type: "image/jpeg" }, bytes(0x89, "PNG", 0, 0, 0, 0))).toBe("png");
  });
  it("sizes SVGs for rasterizing", () => {
    expect(svgRasterSize('<svg width="100" height="50">')).toEqual({ width: 1024, height: 512 });
    expect(svgRasterSize('<svg viewBox="0 0 2000 1000">')).toEqual({ width: 2000, height: 1000 });
    expect(svgRasterSize('<svg viewBox="0 0 10000 5000">')).toEqual({ width: 4096, height: 2048 });
    expect(svgRasterSize('<svg width="300" viewBox="0 0 30 60">')).toEqual({ width: 512, height: 1024 });
    expect(svgRasterSize("<svg>")).toEqual({ width: 1024, height: 1024 });
  });
  it("gives SVGs an explicit size", () => {
    expect(sizeSvg('<svg xmlns="x" width="10" height="20"><g/></svg>', 100, 200)).toBe('<svg width="100" height="200" xmlns="x" viewBox="0 0 10 20"><g/></svg>');
    expect(sizeSvg('<svg viewBox="0 0 1 1">', 5, 5)).toBe('<svg width="5" height="5" viewBox="0 0 1 1">');
  });
  it("parses page ranges", () => {
    expect(parsePageRange("", 3)).toEqual([1, 2, 3]);
    expect(parsePageRange("all", 2)).toEqual([1, 2]);
    expect(parsePageRange("1-3, 5", 10)).toEqual([1, 2, 3, 5]);
    expect(parsePageRange("8-", 10)).toEqual([8, 9, 10]);
    expect(parsePageRange("3-1,99,0", 4)).toEqual([1, 2, 3]);
  });
});

describe("rename pattern", () => {
  const date = new Date(2026, 0, 5);
  it("fills tokens and adds the extension", () => {
    expect(renameOutput("{name}-{n}", { name: "IMG_1.HEIC", n: 3, ext: "jpg" })).toBe("IMG_1-3.jpg");
    expect(renameOutput("trip {nnn}", { name: "x.png", n: 7, ext: "webp" })).toBe("trip 007.webp");
    expect(renameOutput("{name}_{w}x{h}_{date}", { name: "a.png", n: 1, w: 640, h: 480, ext: "png", date })).toBe("a_640x480_2026-01-05.png");
  });
  it("keeps names safe", () => {
    expect(renameOutput("", { name: "a.png", n: 1, ext: "jpg" })).toBe("a.jpg");
    expect(renameOutput("a/b:c", { name: "z.png", n: 1, ext: "jpg" })).toBe("a-b-c.jpg");
    expect(renameOutput("...", { name: "z.png", n: 1, ext: "jpg" })).toBe("z.jpg");
  });
});

describe("crop & resize math", () => {
  it("crops by ratio around a centre", () => {
    expect(cropPixels(4000, 3000, { mode: "ratio", ratio: 1, cx: 0.5, cy: 0.5, k: 1 })).toEqual({ x: 500, y: 0, w: 3000, h: 3000 });
    expect(cropPixels(4000, 3000, { mode: "ratio", ratio: 1, cx: 0, cy: 0.5, k: 0.5 })).toEqual({ x: 0, y: 750, w: 1500, h: 1500 });
    expect(cropPixels(100, 100, { mode: "free", x: 0.1, y: 0.2, w: 2, h: 0.5 })).toEqual({ x: 10, y: 20, w: 90, h: 50 });
    expect(cropPixels(10, 20, { mode: "none" })).toEqual({ x: 0, y: 0, w: 10, h: 20 });
  });
  it("resizes by px, percent, longest side and presets", () => {
    expect(resizePlan(4000, 3000, { mode: "px", width: 800, height: null })).toMatchObject({ cw: 800, ch: 600 });
    expect(resizePlan(4000, 3000, { mode: "px", width: null, height: 300 })).toMatchObject({ cw: 400, ch: 300 });
    expect(resizePlan(4000, 3000, { mode: "percent", percent: 25 })).toMatchObject({ cw: 1000, ch: 750 });
    expect(resizePlan(4000, 3000, { mode: "longest", px: 2000 })).toMatchObject({ cw: 2000, ch: 1500 });
    expect(resizePlan(800, 600, { mode: "longest", px: 2000 })).toMatchObject({ cw: 800, ch: 600 });
    expect(resizePlan(4000, 3000, { mode: "preset", id: "ig-post", fit: "cover" })).toMatchObject({ cw: 1080, ch: 1080, sx: 500, sw: 3000, padded: false });
    expect(resizePlan(4000, 2000, { mode: "preset", id: "ig-post", fit: "contain" })).toMatchObject({ cw: 1080, ch: 1080, dw: 1080, dh: 540, dy: 270, padded: true });
    expect(resizePlan(1000, 500, { mode: "preset", id: "hd", fit: "cover" })).toMatchObject({ cw: 1000, ch: 500 });
  });
  it("chains rotate → crop → resize", () => {
    expect(outputSize(4000, 3000, { rotate: 90, crop: { mode: "none" }, resize: { mode: "percent", percent: 50 } })).toEqual({ w: 1500, h: 2000 });
  });
  it("anchors watermarks", () => {
    expect(watermarkAnchor(100, 50, "br", 5)).toMatchObject({ x: 95, y: 45, align: "right", baseline: "bottom" });
    expect(watermarkAnchor(100, 50, "c", 5)).toMatchObject({ x: 50, y: 25, align: "center", baseline: "middle" });
    expect(watermarkAnchor(100, 50, "tl", 5)).toMatchObject({ x: 5, y: 5, align: "left", baseline: "top" });
  });
  it("places images on PDF pages", () => {
    const p = pdfPlacement(2000, 1000, "a4", 0);
    expect(p.pageW).toBeCloseTo(841.89); // landscape
    expect(p.w).toBeCloseTo(841.89);
    expect(p.y).toBeCloseTo((595.28 - 420.945) / 2);
    const f = pdfPlacement(100, 200, "fit", 10, 400);
    expect(f).toMatchObject({ pageW: 220, pageH: 420, x: 10, w: 200, h: 400 });
  });
});

describe("ICO writer", () => {
  it("writes a valid header and directory", () => {
    const a = bytes(0x89, "PNG", 1, 2, 3);
    const b = bytes(0x89, "PNG", 9);
    const ico = writeIco([
      { size: 256, png: a },
      { size: 16, png: b },
    ]);
    const v = new DataView(ico.buffer);
    expect([v.getUint16(0, true), v.getUint16(2, true), v.getUint16(4, true)]).toEqual([0, 1, 2]);
    // Sorted small → large; 256 is stored as 0.
    expect(ico[6]).toBe(16);
    expect(ico[22]).toBe(0);
    expect(v.getUint16(6 + 6, true)).toBe(32);
    expect(v.getUint32(6 + 12, true)).toBe(38);
    expect(v.getUint32(22 + 12, true)).toBe(38 + b.length);
    expect(ico.length).toBe(38 + a.length + b.length);
    const dir = readIcoDirectory(ico);
    expect(dir.map((d) => [d.width, d.png])).toEqual([
      [16, true],
      [256, true],
    ]);
  });
  it("rejects bad sizes", () => {
    expect(() => writeIco([])).toThrow();
    expect(() => writeIco([{ size: 512, png: bytes(1) }])).toThrow();
  });
});

describe("BMP and GIF writers", () => {
  it("writes a bottom-up 24-bit BMP", () => {
    const px = Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 255]); // red, green (1 row × 2)
    const bmp = writeBmp(px, 2, 1);
    expect(String.fromCharCode(bmp[0], bmp[1])).toBe("BM");
    expect(bmp.length).toBe(54 + 8);
    expect([...bmp.subarray(54, 60)]).toEqual([0, 0, 255, 0, 255, 0]);
  });

  // Minimal GIF LZW decoder to round-trip the encoder.
  function lzwDecode(data: Uint8Array, minCode: number): number[] {
    const clear = 1 << minCode;
    const eoi = clear + 1;
    let size = minCode + 1;
    let dict: number[][] = [];
    const reset = () => {
      dict = Array.from({ length: clear + 2 }, (_, i) => [i]);
      size = minCode + 1;
    };
    reset();
    let bitPos = 0;
    const read = () => {
      let code = 0;
      for (let i = 0; i < size; i++) {
        const byte = data[(bitPos + i) >> 3];
        code |= ((byte >> ((bitPos + i) & 7)) & 1) << i;
      }
      bitPos += size;
      return code;
    };
    const out: number[] = [];
    let prev: number[] | null = null;
    for (;;) {
      const code = read();
      if (code === clear) {
        reset();
        prev = null;
        continue;
      }
      if (code === eoi) break;
      let entry: number[];
      if (code < dict.length) entry = dict[code];
      else entry = [...prev!, prev![0]];
      out.push(...entry);
      if (prev) dict.push([...prev, entry[0]]);
      prev = entry;
      if (dict.length === 1 << size && size < 12) size++;
    }
    return out;
  }

  it("LZW round-trips, including table resets", () => {
    const input = new Uint8Array(20000);
    let seed = 7;
    for (let i = 0; i < input.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      input[i] = i % 3 === 0 ? seed % 200 : input[i - 1];
    }
    expect(lzwDecode(lzwEncode(input, 8), 8)).toEqual([...input]);
    const small = Uint8Array.from([0, 1, 1, 1, 0, 0, 3, 3, 3, 3]);
    expect(lzwDecode(lzwEncode(small, 2), 2)).toEqual([...small]);
  });

  it("quantizes to a small palette with transparency", () => {
    const px = Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 0, 0, 255, 0, 0, 255]);
    const q = quantize(px, 255);
    expect(q.transparent).toBe(2);
    expect(q.indices[0]).toBe(q.indices[3]);
    expect(q.indices[2]).toBe(2);
    expect(q.palette[q.indices[1]][2]).toBeGreaterThan(200);
  });

  it("writes a GIF89a file", () => {
    const px = new Uint8Array(4 * 4 * 4).fill(200);
    const gif = encodeGif(px, 4, 4);
    expect(String.fromCharCode(...gif.subarray(0, 6))).toBe("GIF89a");
    expect(gif[6]).toBe(4);
    expect(gif[gif.length - 1]).toBe(0x3b);
  });
});

describe("EXIF copy", () => {
  // SOI, APP0 (len 4), APP1 Exif with IFD0 holding Orientation = 6, SOS…
  const tiff = [0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0];
  const app1Payload = [..."Exif\0\0"].map((c) => c.charCodeAt(0)).concat(tiff);
  const app1 = [0xff, 0xe1, 0, app1Payload.length + 2, ...app1Payload];
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, ...app1, 0xff, 0xda, 0, 2, 9, 9]);

  it("finds the EXIF segment and resets orientation", () => {
    const seg = findJpegExif(jpeg)!;
    expect(seg).not.toBeNull();
    expect(seg.length).toBe(app1.length);
    const fixed = resetExifOrientation(seg);
    expect(fixed[10 + 8 + 2 + 8]).toBe(1);
    expect(seg[10 + 8 + 2 + 8]).toBe(6);
  });
  it("inserts EXIF after JFIF", () => {
    const plain = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xda, 0, 2]);
    const seg = findJpegExif(jpeg)!;
    const out = insertJpegExif(plain, seg);
    expect([...out.subarray(0, 8)]).toEqual([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2]);
    expect(findJpegExif(out)?.length).toBe(seg.length);
    expect(out.length).toBe(plain.length + seg.length);
    expect(findJpegExif(plain)).toBeNull();
  });
});

describe("batch pool", () => {
  it("sizes the pool from CPU count (1–3)", () => {
    expect(poolSize(undefined)).toBe(1);
    expect(poolSize(1)).toBe(1);
    expect(poolSize(4)).toBe(3);
    expect(poolSize(16)).toBe(3);
  });
  it("limits a batch to 30 files", () => {
    expect(MAX_BATCH).toBe(30);
    expect(takeUpTo(28, [1, 2, 3, 4])).toEqual({ accepted: [1, 2], rejected: 2 });
    expect(takeUpTo(31, [1])).toEqual({ accepted: [], rejected: 1 });
  });
  it("never exceeds the concurrency limit and finishes every job", async () => {
    let running = 0;
    let peak = 0;
    const seen: number[] = [];
    await runPool(
      Array.from({ length: 10 }, (_, i) => i),
      3,
      async (n) => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 5 + (n % 3) * 3));
        if (n === 4) throw new Error("boom");
        seen.push(n);
        running--;
      },
      { onError: () => running-- },
    );
    expect(peak).toBe(3);
    expect(seen.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 5, 6, 7, 8, 9]);
  });
  it("stops starting jobs after abort", async () => {
    const ctl = new AbortController();
    const started: number[] = [];
    await runPool([1, 2, 3, 4, 5], 2, async (n) => {
      started.push(n);
      if (n === 2) ctl.abort();
      await Promise.resolve();
    }, { signal: ctl.signal });
    expect(started).toEqual([1, 2]);
  });
});
