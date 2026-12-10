import { describe, expect, it } from "vitest";
import {
  addBookmark,
  baseMime,
  bookmarkLabel,
  elapsedMs,
  exceedsUploadLimit,
  extensionForMime,
  extensionFromName,
  formatTimestamp,
  labelBookmark,
  MIME_CANDIDATES,
  pauseTimer,
  pickMimeType,
  removeBookmark,
  resumeTimer,
  rmsLevel,
  startTimer,
  titleFromFileName,
  transcriptionCredits,
  clampTrim,
  shiftBookmarks,
  encodeWav,
} from "./recorder-utils";

describe("pickMimeType", () => {
  it("returns the first supported candidate", () => {
    expect(pickMimeType(() => true)).toBe("audio/webm;codecs=opus");
    expect(pickMimeType((t) => t === "audio/mp4" || t === "audio/wav")).toBe("audio/mp4");
  });
  it("returns null when nothing is supported", () => {
    expect(pickMimeType(() => false)).toBeNull();
  });
  it("survives browsers that throw", () => {
    expect(
      pickMimeType((t) => {
        if (t.startsWith("audio/webm")) throw new Error("nope");
        return t === "audio/ogg;codecs=opus";
      }),
    ).toBe("audio/ogg;codecs=opus");
  });
  it("prefers opus webm, then mp4 (Safari)", () => {
    expect(MIME_CANDIDATES.indexOf("audio/webm;codecs=opus")).toBe(0);
    expect(MIME_CANDIDATES.indexOf("audio/mp4")).toBeLessThan(MIME_CANDIDATES.indexOf("audio/wav"));
  });
});

describe("mime + file names", () => {
  it("strips codec params", () => expect(baseMime("Audio/WebM; codecs=opus")).toBe("audio/webm"));
  it("maps mime to extension", () => {
    expect(extensionForMime("audio/webm;codecs=opus")).toBe("webm");
    expect(extensionForMime("audio/mp4")).toBe("m4a");
    expect(extensionForMime("audio/mpeg")).toBe("mp3");
    expect(extensionForMime("audio/x-wav")).toBe("wav");
    expect(extensionForMime("audio/ogg;codecs=opus")).toBe("ogg");
    expect(extensionForMime("")).toBe("webm");
    expect(extensionForMime("application/x-unknown", "bin")).toBe("bin");
  });
  it("reads extensions and titles from names", () => {
    expect(extensionFromName("Team sync.final.M4A")).toBe("m4a");
    expect(extensionFromName("no-extension")).toBe("");
    expect(titleFromFileName("Team sync.m4a")).toBe("Team sync");
    expect(titleFromFileName(".mp3")).toBe("Recording");
  });
});

describe("formatTimestamp", () => {
  it("formats m:ss and h:mm:ss", () => {
    expect(formatTimestamp(5)).toBe("0:05");
    expect(formatTimestamp(83.9)).toBe("1:23");
    expect(formatTimestamp(3723)).toBe("1:02:03");
  });
  it("guards bad input", () => {
    expect(formatTimestamp(-1)).toBe("0:00");
    expect(formatTimestamp(Number.NaN)).toBe("0:00");
    expect(formatTimestamp(Infinity)).toBe("0:00");
  });
});

describe("timer", () => {
  it("excludes paused time", () => {
    let t = startTimer(1000);
    expect(elapsedMs(t, 3000)).toBe(2000);
    t = pauseTimer(t, 3000);
    expect(elapsedMs(t, 9000)).toBe(2000); // frozen while paused
    t = resumeTimer(t, 9000);
    expect(elapsedMs(t, 10_000)).toBe(3000);
    t = pauseTimer(t, 11_000);
    t = resumeTimer(t, 12_000);
    expect(elapsedMs(t, 13_000)).toBe(5000); // 12 s wall clock − 7 s paused
  });
  it("ignores double pause / resume", () => {
    let t = startTimer(0);
    t = pauseTimer(t, 100);
    expect(pauseTimer(t, 500)).toBe(t);
    t = resumeTimer(t, 200);
    expect(resumeTimer(t, 900)).toBe(t);
    expect(elapsedMs(t, 300)).toBe(200);
  });
});

describe("bookmarks", () => {
  it("adds sorted and ignores near-duplicates", () => {
    let list = addBookmark([], 12.34, "a");
    list = addBookmark(list, 3, "b");
    list = addBookmark(list, 12.6, "c"); // within 0.75 s of 12.3
    expect(list.map((b) => [b.id, b.t])).toEqual([
      ["b", 3],
      ["a", 12.3],
    ]);
  });
  it("labels and removes", () => {
    let list = addBookmark([], 1, "a");
    list = labelBookmark(list, "a", "Budget");
    expect(list[0].label).toBe("Budget");
    expect(bookmarkLabel(list[0], 0)).toBe("0:01 · Budget");
    expect(bookmarkLabel({ id: "x", t: 65, label: " " }, 1)).toBe("Bookmark 2 · 1:05");
    expect(removeBookmark(list, "a")).toEqual([]);
  });
});

describe("limits + levels", () => {
  it("checks the upload limit in MB", () => {
    expect(exceedsUploadLimit(25 * 1024 * 1024, 25)).toBe(false);
    expect(exceedsUploadLimit(25 * 1024 * 1024 + 1, 25)).toBe(true);
  });
  it("computes RMS of 8-bit samples", () => {
    expect(rmsLevel([128, 128, 128])).toBe(0);
    expect(rmsLevel([0, 255, 0, 255])).toBeGreaterThan(0.99);
    expect(rmsLevel([])).toBe(0);
  });
});

describe("credits", () => {
  it("charges 1 credit per started 10 minutes", () => {
    expect(transcriptionCredits(1)).toBe(1);
    expect(transcriptionCredits(600)).toBe(1);
    expect(transcriptionCredits(601)).toBe(2);
    expect(transcriptionCredits(3600)).toBe(6);
    expect(transcriptionCredits(null)).toBeNull();
    expect(transcriptionCredits(0)).toBeNull();
  });
});

describe("trim", () => {
  it("clamps and orders the range", () => {
    expect(clampTrim(-2, 50, 30)).toEqual({ start: 0, end: 30 });
    expect(clampTrim(20, 10, 30)).toEqual({ start: 10, end: 20 });
    expect(clampTrim(29.9, 30, 30)).toEqual({ start: 29.5, end: 30 });
  });
  it("re-times bookmarks", () => {
    const list = [{ id: "a", t: 2, label: "" }, { id: "b", t: 12.34, label: "x" }, { id: "c", t: 40, label: "" }];
    expect(shiftBookmarks(list, 10, 30)).toEqual([{ id: "b", t: 2.3, label: "x" }]);
  });
  it("encodes a valid WAV header", () => {
    const buf = encodeWav([new Float32Array([0, 1, -1]), new Float32Array([0.5, 0, 0])], 8000);
    const v = new DataView(buf);
    expect(buf.byteLength).toBe(44 + 3 * 2 * 2);
    expect(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3))).toBe("RIFF");
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(8000);
    expect(v.getInt16(46, true)).toBe(16383); // 0.5 * 0x7fff, truncated
    expect(v.getInt16(48, true)).toBe(0x7fff);
    expect(v.getInt16(52, true)).toBe(-0x8000);
  });
});
