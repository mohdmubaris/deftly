/** Byte-level image writers that browsers can't produce from a canvas (pure, unit-tested). */

/** ICO with PNG-compressed entries (Windows Vista+, every browser). Sizes above 256 are rejected. */
export function writeIco(entries: { size: number; png: Uint8Array }[]): Uint8Array {
  if (!entries.length) throw new Error("An icon needs at least one size.");
  const sorted = [...entries].sort((a, b) => a.size - b.size);
  const headerLen = 6 + 16 * sorted.length;
  const total = headerLen + sorted.reduce((n, e) => n + e.png.length, 0);
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  v.setUint16(0, 0, true);
  v.setUint16(2, 1, true); // 1 = icon
  v.setUint16(4, sorted.length, true);
  let offset = headerLen;
  sorted.forEach((e, i) => {
    if (e.size < 1 || e.size > 256) throw new Error("Icon sizes must be 1–256 px.");
    const p = 6 + i * 16;
    out[p] = e.size === 256 ? 0 : e.size; // 0 means 256
    out[p + 1] = e.size === 256 ? 0 : e.size;
    out[p + 2] = 0; // palette colours
    out[p + 3] = 0;
    v.setUint16(p + 4, 1, true); // colour planes
    v.setUint16(p + 6, 32, true); // bits per pixel
    v.setUint32(p + 8, e.png.length, true);
    v.setUint32(p + 12, offset, true);
    out.set(e.png, offset);
    offset += e.png.length;
  });
  return out;
}

/** Reads the directory of an ICO file: size and where each image's bytes are. */
export function readIcoDirectory(bytes: Uint8Array): { width: number; height: number; offset: number; length: number; png: boolean }[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 6 || v.getUint16(0, true) !== 0) return [];
  const count = v.getUint16(4, true);
  const out = [];
  for (let i = 0; i < count; i++) {
    const p = 6 + i * 16;
    if (p + 16 > bytes.length) break;
    const offset = v.getUint32(p + 12, true);
    const length = v.getUint32(p + 8, true);
    if (offset + length > bytes.length) continue;
    const png = bytes[offset] === 0x89 && bytes[offset + 1] === 0x50 && bytes[offset + 2] === 0x4e && bytes[offset + 3] === 0x47;
    out.push({ width: bytes[p] || 256, height: bytes[p + 1] || 256, offset, length, png });
  }
  return out;
}

/** 24-bit BMP (alpha is dropped — composite on a background first). */
export function writeBmp(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number): Uint8Array {
  const rowSize = Math.ceil((w * 3) / 4) * 4;
  const dataSize = rowSize * h;
  const out = new Uint8Array(54 + dataSize);
  const v = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  v.setUint32(2, out.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true); // positive = bottom-up rows
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(30, 0, true); // BI_RGB
  v.setUint32(34, dataSize, true);
  v.setInt32(38, 2835, true); // 72 dpi
  v.setInt32(42, 2835, true);
  for (let y = 0; y < h; y++) {
    const row = 54 + (h - 1 - y) * rowSize;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = row + x * 3;
      out[d] = rgba[s + 2];
      out[d + 1] = rgba[s + 1];
      out[d + 2] = rgba[s];
    }
  }
  return out;
}

/* ---------------------------------- GIF ---------------------------------- */

interface Box {
  idx: Uint32Array;
  lo: number;
  hi: number;
}

/**
 * Median-cut palette (up to `maxColors`) over a 15-bit colour histogram, then maps every pixel.
 * Pixels with alpha < 128 get index `maxColors` (the transparent slot) when present.
 */
export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors = 255): { palette: number[][]; indices: Uint8Array; transparent: number | null } {
  const n = rgba.length / 4;
  const hist = new Uint32Array(32768);
  let hasAlpha = false;
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (rgba[p + 3] < 128) {
      hasAlpha = true;
      continue;
    }
    hist[((rgba[p] >> 3) << 10) | ((rgba[p + 1] >> 3) << 5) | (rgba[p + 2] >> 3)]++;
  }
  const keys: number[] = [];
  for (let k = 0; k < 32768; k++) if (hist[k]) keys.push(k);
  const keyArr = Uint32Array.from(keys);
  const comp = (k: number, c: number) => (c === 0 ? k >> 10 : c === 1 ? (k >> 5) & 31 : k & 31);
  const boxes: Box[] = keyArr.length ? [{ idx: keyArr, lo: 0, hi: keyArr.length }] : [];
  const target = Math.max(1, Math.min(maxColors, 255));
  const range = (b: Box) => {
    let best = -1;
    let ch = 0;
    for (let c = 0; c < 3; c++) {
      let mn = 31;
      let mx = 0;
      for (let i = b.lo; i < b.hi; i++) {
        const v = comp(b.idx[i], c);
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      if (mx - mn > best) {
        best = mx - mn;
        ch = c;
      }
    }
    return { spread: best, ch };
  };
  while (boxes.length < target) {
    let pick = -1;
    let pickScore = 0;
    let pickCh = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.hi - b.lo < 2) continue;
      const r = range(b);
      let count = 0;
      for (let j = b.lo; j < b.hi; j++) count += hist[b.idx[j]];
      const score = r.spread * Math.sqrt(count);
      if (r.spread > 0 && score > pickScore) {
        pickScore = score;
        pick = i;
        pickCh = r.ch;
      }
    }
    if (pick < 0) break;
    const b = boxes[pick];
    const sub = Array.from(b.idx.subarray(b.lo, b.hi)).sort((x, y) => comp(x, pickCh) - comp(y, pickCh));
    b.idx.set(sub, b.lo);
    let total = 0;
    for (let j = b.lo; j < b.hi; j++) total += hist[b.idx[j]];
    let acc = 0;
    let mid = b.lo + 1;
    for (let j = b.lo; j < b.hi - 1; j++) {
      acc += hist[b.idx[j]];
      mid = j + 1;
      if (acc >= total / 2) break;
    }
    boxes.splice(pick, 1, { idx: b.idx, lo: b.lo, hi: mid }, { idx: b.idx, lo: mid, hi: b.hi });
  }
  const palette: number[][] = [];
  const lut = new Int16Array(32768).fill(-1);
  for (const b of boxes) {
    let r = 0;
    let g = 0;
    let bl = 0;
    let c = 0;
    for (let j = b.lo; j < b.hi; j++) {
      const k = b.idx[j];
      const w = hist[k];
      r += ((k >> 10) * 8 + 4) * w;
      g += (((k >> 5) & 31) * 8 + 4) * w;
      bl += ((k & 31) * 8 + 4) * w;
      c += w;
      lut[k] = palette.length;
    }
    palette.push([Math.round(r / c), Math.round(g / c), Math.round(bl / c)]);
  }
  if (!palette.length) palette.push([0, 0, 0]);
  const transparent = hasAlpha ? palette.length : null;
  if (transparent !== null) palette.push([0, 0, 0]);
  const indices = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (rgba[p + 3] < 128 && transparent !== null) indices[i] = transparent;
    else indices[i] = Math.max(0, lut[((rgba[p] >> 3) << 10) | ((rgba[p + 1] >> 3) << 5) | (rgba[p + 2] >> 3)]);
  }
  return { palette, indices, transparent };
}

/** GIF LZW compression (variable code width, max 12 bits). Returns raw code stream bytes (not yet in sub-blocks). */
export function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let next = eoi + 1;
  let size = minCodeSize + 1;
  let dict = new Map<number, number>();
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  const emit = (code: number) => {
    acc |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(acc & 0xff);
      acc >>>= 8;
      bits -= 8;
    }
  };
  emit(clear);
  if (!indices.length) {
    emit(eoi);
    if (bits > 0) out.push(acc & 0xff);
    return Uint8Array.from(out);
  }
  let cur = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (cur << 8) | k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      cur = hit;
      continue;
    }
    emit(cur);
    if (next === 4096) {
      emit(clear);
      next = eoi + 1;
      size = minCodeSize + 1;
      dict = new Map();
    } else {
      if (next >= 1 << size) size++;
      dict.set(key, next++);
    }
    cur = k;
  }
  emit(cur);
  emit(eoi);
  if (bits > 0) out.push(acc & 0xff);
  return Uint8Array.from(out);
}

/** Single-frame GIF89a from RGBA pixels (median-cut palette, binary transparency). */
export function encodeGif(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number): Uint8Array {
  const { palette, indices, transparent } = quantize(rgba, 255);
  const bitsPerEntry = Math.max(1, Math.ceil(Math.log2(Math.max(2, palette.length))));
  const tableSize = 1 << bitsPerEntry;
  const minCode = Math.max(2, bitsPerEntry);
  const data = lzwEncode(indices, minCode);
  const bytes: number[] = [];
  const u16 = (v: number) => bytes.push(v & 0xff, (v >> 8) & 0xff);
  for (const c of "GIF89a") bytes.push(c.charCodeAt(0));
  u16(w);
  u16(h);
  bytes.push(0x80 | ((bitsPerEntry - 1) << 4) | (bitsPerEntry - 1), 0, 0);
  for (let i = 0; i < tableSize; i++) {
    const c = palette[i] ?? [0, 0, 0];
    bytes.push(c[0], c[1], c[2]);
  }
  if (transparent !== null) bytes.push(0x21, 0xf9, 4, 0x01, 0, 0, transparent, 0);
  bytes.push(0x2c);
  u16(0);
  u16(0);
  u16(w);
  u16(h);
  bytes.push(0, minCode);
  const head = Uint8Array.from(bytes);
  const blocks = Math.ceil(data.length / 255);
  const out = new Uint8Array(head.length + data.length + blocks + 2);
  out.set(head, 0);
  let p = head.length;
  for (let i = 0; i < data.length; i += 255) {
    const chunk = data.subarray(i, i + 255);
    out[p++] = chunk.length;
    out.set(chunk, p);
    p += chunk.length;
  }
  out[p++] = 0;
  out[p++] = 0x3b;
  return out;
}

/* ---------------------------------- EXIF ---------------------------------- */

/** The raw APP1 "Exif" segment of a JPEG (marker + length + payload), or null. */
export function findJpegExif(jpeg: Uint8Array): Uint8Array | null {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
  let p = 2;
  while (p + 4 <= jpeg.length) {
    if (jpeg[p] !== 0xff) return null;
    const marker = jpeg[p + 1];
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      p += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return null;
    const len = (jpeg[p + 2] << 8) | jpeg[p + 3];
    if (marker === 0xe1 && len >= 8 && String.fromCharCode(...jpeg.subarray(p + 4, p + 10)) === "Exif\0\0") return jpeg.slice(p, p + 2 + len);
    p += 2 + len;
  }
  return null;
}

/** Sets the EXIF Orientation tag to 1 (pixels are already upright after decoding). Returns a copy. */
export function resetExifOrientation(segment: Uint8Array): Uint8Array {
  const seg = segment.slice();
  const t = 10; // TIFF header after FFE1 LLLL "Exif\0\0"
  if (seg.length < t + 8) return seg;
  const le = seg[t] === 0x49;
  const v = new DataView(seg.buffer, seg.byteOffset, seg.byteLength);
  const ifd = t + v.getUint32(t + 4, le);
  if (ifd + 2 > seg.length) return seg;
  const count = v.getUint16(ifd, le);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > seg.length) break;
    if (v.getUint16(e, le) === 0x0112) v.setUint16(e + 8, 1, le);
  }
  return seg;
}

/** Puts an APP1 EXIF segment into a JPEG (after SOI / JFIF APP0), replacing any existing EXIF. */
export function insertJpegExif(jpeg: Uint8Array, segment: Uint8Array): Uint8Array {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return jpeg;
  let p = 2;
  if (jpeg[p] === 0xff && jpeg[p + 1] === 0xe0) p += 2 + ((jpeg[p + 2] << 8) | jpeg[p + 3]);
  // Skip an existing EXIF segment right here.
  let rest = p;
  if (jpeg[rest] === 0xff && jpeg[rest + 1] === 0xe1) rest += 2 + ((jpeg[rest + 2] << 8) | jpeg[rest + 3]);
  const out = new Uint8Array(p + segment.length + (jpeg.length - rest));
  out.set(jpeg.subarray(0, p), 0);
  out.set(segment, p);
  out.set(jpeg.subarray(rest), p + segment.length);
  return out;
}
