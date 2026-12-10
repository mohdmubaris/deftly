import { describe, expect, it } from "vitest";
import { buildDocx } from "./docx-export";
import {
  buildExportModel,
  countMatches,
  displayOwner,
  docBlocks,
  escapeHtml,
  escapeMd,
  highlightParts,
  isRtlText,
  namedSegments,
  normalizeSummary,
  normalizeTranscript,
  renameSpeaker,
  searchSegments,
  speakerColors,
  speakersOf,
  SPEAKER_COLORS,
  toHtml,
  toMarkdown,
  toTxt,
  transcriptPlain,
  type SummaryResult,
  type TranscriptResult,
} from "./transcript";

const transcript: TranscriptResult = {
  text: "Hello team. Budget is due Friday. I'll send it.",
  language: "en",
  durationSec: 75,
  segments: [
    { speaker: "Speaker 1", start: 0, end: 2, text: "Hello team." },
    { speaker: "Speaker 2", start: 2.5, end: 6, text: "Budget is due Friday." },
    { speaker: "Speaker 1", start: 61, end: 64, text: "I'll send the budget." },
  ],
};

const summary: SummaryResult = {
  title: "Budget sync",
  summary: "The team agreed on the budget deadline.",
  keyPoints: ["Budget due Friday"],
  actionItems: [
    { task: "Send the budget", owner: "Speaker 1", due: "Friday" },
    { task: "Review numbers", owner: null, due: null },
  ],
  language: "en",
};

describe("normalize API responses", () => {
  it("cleans transcripts", () => {
    const t = normalizeTranscript({
      text: "",
      language: "ar",
      durationSec: "x",
      segments: [
        { speaker: "Speaker 2", start: 5, end: 6, text: " second " },
        { speaker: null, start: 1, end: 2, text: "first" },
        { speaker: "", start: 3, end: 4, text: "   " },
      ],
    });
    expect(t).toEqual({
      text: "first second",
      language: "ar",
      durationSec: null,
      segments: [
        { speaker: null, start: 1, end: 2, text: "first" },
        { speaker: "Speaker 2", start: 5, end: 6, text: "second" },
      ],
    });
    expect(normalizeTranscript(null)).toEqual({ text: "", language: null, durationSec: null, segments: [] });
  });
  it("cleans summaries", () => {
    expect(normalizeSummary({ title: " T ", summary: "S", keyPoints: ["a", 3, ""], actionItems: [{ task: "Do", owner: "", due: "Mon" }, { task: "" }] })).toEqual({
      title: "T",
      summary: "S",
      keyPoints: ["a"],
      actionItems: [{ task: "Do", owner: null, due: "Mon" }],
      language: undefined,
    });
  });
});

describe("speakers", () => {
  it("lists speakers in first-appearance order with stable colours", () => {
    expect(speakersOf(transcript.segments)).toEqual(["Speaker 1", "Speaker 2"]);
    expect(speakerColors(transcript.segments)).toEqual({ "Speaker 1": SPEAKER_COLORS[0], "Speaker 2": SPEAKER_COLORS[1] });
    expect(speakersOf([{ speaker: null, start: 0, end: 1, text: "x" }])).toEqual([]);
  });
  it("renames every segment of a speaker and can reset", () => {
    let names = renameSpeaker({}, "Speaker 1", "  Sara   K ");
    expect(names).toEqual({ "Speaker 1": "Sara K" });
    expect(namedSegments(transcript.segments, names).map((s) => s.speaker)).toEqual(["Sara K", "Speaker 2", "Sara K"]);
    expect(displayOwner("Speaker 1", names)).toBe("Sara K");
    expect(displayOwner("Omar", names)).toBe("Omar");
    names = renameSpeaker(names, "Speaker 1", "");
    expect(names).toEqual({});
  });
  it("builds plain text with names", () => {
    expect(transcriptPlain(transcript, { "Speaker 2": "Omar" })).toBe("Speaker 1: Hello team.\nOmar: Budget is due Friday.\nSpeaker 1: I'll send the budget.");
    expect(transcriptPlain({ ...transcript, segments: [] }, {})).toBe(transcript.text);
  });
});

describe("search", () => {
  it("filters by text and renamed speaker", () => {
    expect(searchSegments(transcript.segments, "budget")).toEqual([1, 2]);
    expect(searchSegments(transcript.segments, "omar", { "Speaker 2": "Omar" })).toEqual([1]);
    expect(searchSegments(transcript.segments, "  ")).toEqual([0, 1, 2]);
  });
  it("splits highlight parts case-insensitively", () => {
    expect(highlightParts("Budget and budget", "BUDGET")).toEqual([
      { text: "Budget", match: true },
      { text: " and ", match: false },
      { text: "budget", match: true },
    ]);
    expect(highlightParts("abc", "")).toEqual([{ text: "abc", match: false }]);
    expect(highlightParts("abc", "z")).toEqual([{ text: "abc", match: false }]);
    expect(countMatches(transcript.segments, "budget")).toBe(2);
  });
});

describe("exports", () => {
  const model = buildExportModel({
    title: "  ",
    dateLabel: "9 Dec 2026",
    durationSec: 75,
    transcript,
    summary,
    speakerNames: { "Speaker 1": "Sara" },
    done: [true, false],
    bookmarks: [{ id: "a", t: 61, label: "Budget" }],
  });

  it("builds a model with names, ticks and meta", () => {
    expect(model.title).toBe("Budget sync");
    expect(model.meta).toEqual(["9 Dec 2026", "Length 1:15", "Speakers: Sara, Speaker 2"]);
    expect(model.actionItems[0]).toEqual({ task: "Send the budget", owner: "Sara", due: "Friday", done: true });
    expect(model.segments[2]).toEqual({ time: "1:01", speaker: "Sara", text: "I'll send the budget." });
    expect(model.bookmarks).toEqual([{ time: "1:01", label: "Budget" }]);
  });

  it("writes .txt", () => {
    const txt = toTxt(model);
    expect(txt).toContain("Budget sync\n9 Dec 2026 · Length 1:15");
    expect(txt).toContain("[x] Send the budget (owner: Sara, due: Friday)");
    expect(txt).toContain("[ ] Review numbers\n");
    expect(txt).toContain("[1:01] Sara: I'll send the budget.");
  });

  it("writes .md with escaping", () => {
    const md = toMarkdown(model);
    expect(md.startsWith("# Budget sync\n")).toBe(true);
    expect(md).toContain("## Action items\n\n- [x] Send the budget — owner: Sara, due: Friday");
    expect(md).toContain("**[0:02] Speaker 2:** Budget is due Friday.");
    expect(escapeMd("a*b_[c]")).toBe("a\\*b\\_\\[c\\]");
  });

  it("writes clipboard HTML safely", () => {
    const html = toHtml({ ...model, title: "<script>" });
    expect(html).toContain("<h1>&lt;script&gt;</h1>");
    expect(html).toContain("☑ Send the budget");
    expect(escapeHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });

  it("uses the plain transcript when there are no segments", () => {
    const m = buildExportModel({ title: "Note", transcript: { ...transcript, segments: [] }, summary: null, speakerNames: {} });
    expect(m.plainTranscript).toBe(transcript.text);
    expect(toTxt(m)).toContain(`TRANSCRIPT\n${transcript.text}`);
  });

  it("marks Arabic blocks as RTL for Word", () => {
    expect(isRtlText("مرحبا")).toBe(true);
    expect(isRtlText("hello")).toBe(false);
    const blocks = docBlocks(buildExportModel({ title: "x", transcript: { ...transcript, segments: [{ speaker: null, start: 0, end: 1, text: "مرحبا بالجميع" }] }, summary: null, speakerNames: {} }));
    expect(blocks.find((b) => b.kind === "segment")).toMatchObject({ rtl: true, speaker: null });
    expect(docBlocks(model).map((b) => b.kind)).toEqual(["title", "meta", "heading", "paragraph", "heading", "bullet", "heading", "check", "check", "heading", "bullet", "heading", "segment", "segment", "segment"]);
  });

  it("packs a real .docx (zip) file", async () => {
    const blob = await buildDocx(model);
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    expect(blob.size).toBeGreaterThan(1000);
    expect(String.fromCharCode(head[0], head[1])).toBe("PK");
  });
});
