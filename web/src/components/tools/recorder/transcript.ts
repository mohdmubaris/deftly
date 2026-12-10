/** Transcript / summary model + export builders (pure, unit tested). Shapes follow docs/API.md. */
import { formatTimestamp, type Bookmark } from "./recorder-utils";

export interface TranscriptSegment {
  speaker: string | null;
  start: number;
  end: number;
  text: string;
}

export interface TranscriptResult {
  text: string;
  language: string | null;
  durationSec: number | null;
  segments: TranscriptSegment[];
}

export interface ActionItem {
  task: string;
  owner: string | null;
  due: string | null;
}

export interface SummaryResult {
  title: string;
  summary: string;
  keyPoints: string[];
  actionItems: ActionItem[];
  language?: string;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const strOrNull = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Defensive parse of the /ai/transcribe response (drops empty segments, sorts by start). */
export function normalizeTranscript(raw: unknown): TranscriptResult {
  const r = (raw ?? {}) as Record<string, unknown>;
  const segments = (Array.isArray(r.segments) ? r.segments : [])
    .map((s) => {
      const o = (s ?? {}) as Record<string, unknown>;
      return { speaker: strOrNull(o.speaker), start: Math.max(0, num(o.start)), end: Math.max(0, num(o.end)), text: str(o.text).trim() };
    })
    .filter((s) => s.text)
    .sort((a, b) => a.start - b.start);
  const text = str(r.text).trim() || segments.map((s) => s.text).join(" ");
  const durationSec = typeof r.durationSec === "number" && Number.isFinite(r.durationSec) ? r.durationSec : null;
  return { text, language: strOrNull(r.language), durationSec, segments };
}

/** Defensive parse of the /ai/summarize response. */
export function normalizeSummary(raw: unknown): SummaryResult {
  const r = (raw ?? {}) as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    title: str(r.title).trim(),
    summary: str(r.summary).trim(),
    keyPoints: list(r.keyPoints).map(str).map((s) => s.trim()).filter(Boolean),
    actionItems: list(r.actionItems)
      .map((a) => {
        const o = (a ?? {}) as Record<string, unknown>;
        return { task: str(o.task).trim(), owner: strOrNull(o.owner), due: strOrNull(o.due) };
      })
      .filter((a) => a.task),
    language: strOrNull(r.language) ?? undefined,
  };
}

/** Original speaker label ("Speaker 1") → the name the user typed ("Sara"). */
export type SpeakerNames = Record<string, string>;

/* ───────────── Speakers ───────────── */

/** Speaker chip colours — theme tokens only, so they follow the user's accent and light/dark mode. */
export const SPEAKER_COLORS = ["var(--accent)", "var(--success)", "var(--warning)", "var(--ink-2)", "var(--accent-deep)", "var(--accent-soft)", "var(--ink-3)", "var(--danger)"] as const;

/** Unique speaker labels in order of first appearance (nulls skipped). */
export function speakersOf(segments: TranscriptSegment[]): string[] {
  const seen: string[] = [];
  for (const s of segments) if (s.speaker && !seen.includes(s.speaker)) seen.push(s.speaker);
  return seen;
}

/** Stable colour per speaker label, by order of first appearance. */
export function speakerColors(segments: TranscriptSegment[]): Record<string, string> {
  const out: Record<string, string> = {};
  speakersOf(segments).forEach((label, i) => (out[label] = SPEAKER_COLORS[i % SPEAKER_COLORS.length]));
  return out;
}

export function displaySpeaker(label: string | null | undefined, names: SpeakerNames): string | null {
  if (!label) return null;
  return names[label]?.trim() || label;
}

/** Renames every segment of `label`. An empty name restores the original label. */
export function renameSpeaker(names: SpeakerNames, label: string, name: string): SpeakerNames {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 40);
  const next = { ...names };
  if (!clean || clean === label) delete next[label];
  else next[label] = clean;
  return next;
}

/** Segments with display names applied (used for exports and the summary request). */
export function namedSegments(segments: TranscriptSegment[], names: SpeakerNames): TranscriptSegment[] {
  return segments.map((s) => ({ ...s, speaker: displaySpeaker(s.speaker, names) }));
}

/** Action-item owners refer to speaker labels — show the renamed speaker where it matches. */
export function displayOwner(owner: string | null, names: SpeakerNames): string | null {
  if (!owner) return null;
  return names[owner]?.trim() || owner;
}

/** Plain transcript text, with "Name: " prefixes when speakers are known. */
export function transcriptPlain(result: TranscriptResult, names: SpeakerNames): string {
  if (!result.segments.length) return result.text.trim();
  return namedSegments(result.segments, names)
    .map((s) => (s.speaker ? `${s.speaker}: ${s.text}` : s.text))
    .join("\n");
}

/* ───────────── Search ───────────── */

const norm = (s: string) => s.toLocaleLowerCase();

/** Segments whose text (or displayed speaker name) contains the query. Returns original indexes. */
export function searchSegments(segments: TranscriptSegment[], query: string, names: SpeakerNames = {}): number[] {
  const q = norm(query.trim());
  const idx: number[] = [];
  segments.forEach((s, i) => {
    if (!q || norm(s.text).includes(q) || norm(displaySpeaker(s.speaker, names) ?? "").includes(q)) idx.push(i);
  });
  return idx;
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

/** Splits text into matching / non-matching parts for <mark> highlighting (case-insensitive). */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const q = query.trim();
  if (!q) return [{ text, match: false }];
  const hay = norm(text);
  const needle = norm(q);
  const parts: HighlightPart[] = [];
  let from = 0;
  for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false });
    parts.push({ text: text.slice(at, at + needle.length), match: true });
    from = at + needle.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false });
  return parts.length ? parts : [{ text, match: false }];
}

/** Total occurrences of the query across the given segments. */
export function countMatches(segments: TranscriptSegment[], query: string): number {
  const q = norm(query.trim());
  if (!q) return 0;
  let n = 0;
  for (const s of segments) {
    const hay = norm(s.text);
    for (let at = hay.indexOf(q); at !== -1; at = hay.indexOf(q, at + q.length)) n++;
  }
  return n;
}

/* ───────────── Export model ───────────── */

export const isRtlText = (s: string) => /[֐-ࣿיִ-﷿ﹰ-﻿]/.test(s);

export interface ExportInput {
  title: string;
  /** Already-formatted date label (formatted in an event handler, never during render). */
  dateLabel?: string;
  durationSec?: number | null;
  transcript: TranscriptResult | null;
  summary: SummaryResult | null;
  speakerNames: SpeakerNames;
  /** indexes of action items the user ticked */
  done?: boolean[];
  bookmarks?: Bookmark[];
}

export interface ExportModel {
  title: string;
  meta: string[];
  summary: string | null;
  keyPoints: string[];
  actionItems: { task: string; owner: string | null; due: string | null; done: boolean }[];
  bookmarks: { time: string; label: string }[];
  segments: { time: string; speaker: string | null; text: string }[];
  /** transcript text when the provider returned no segments */
  plainTranscript: string | null;
}

export function buildExportModel(input: ExportInput): ExportModel {
  const { transcript, summary, speakerNames: names } = input;
  const meta: string[] = [];
  if (input.dateLabel) meta.push(input.dateLabel);
  const dur = input.durationSec ?? transcript?.durationSec ?? null;
  if (dur && dur > 0) meta.push(`Length ${formatTimestamp(dur)}`);
  const speakers = transcript ? speakersOf(transcript.segments).map((l) => displaySpeaker(l, names)!) : [];
  if (speakers.length) meta.push(`Speakers: ${speakers.join(", ")}`);
  const segs = transcript?.segments ?? [];
  return {
    title: input.title.trim() || summary?.title || "Recording",
    meta,
    summary: summary?.summary?.trim() || null,
    keyPoints: summary?.keyPoints ?? [],
    actionItems: (summary?.actionItems ?? []).map((a, i) => ({ task: a.task, owner: displayOwner(a.owner, names), due: a.due, done: Boolean(input.done?.[i]) })),
    bookmarks: (input.bookmarks ?? []).map((b, i) => ({ time: formatTimestamp(b.t), label: b.label.trim() || `Bookmark ${i + 1}` })),
    segments: namedSegments(segs, names).map((s) => ({ time: formatTimestamp(s.start), speaker: s.speaker, text: s.text.trim() })),
    plainTranscript: transcript && !segs.length ? transcript.text.trim() || null : null,
  };
}

const actionSuffix = (a: { owner: string | null; due: string | null }) =>
  [a.owner ? `owner: ${a.owner}` : "", a.due ? `due: ${a.due}` : ""].filter(Boolean).join(", ");

export function toTxt(m: ExportModel): string {
  const out: string[] = [m.title];
  if (m.meta.length) out.push(m.meta.join(" · "));
  if (m.summary) out.push("", "SUMMARY", m.summary);
  if (m.keyPoints.length) out.push("", "KEY POINTS", ...m.keyPoints.map((k) => `• ${k}`));
  if (m.actionItems.length) {
    out.push("", "ACTION ITEMS");
    for (const a of m.actionItems) {
      const extra = actionSuffix(a);
      out.push(`[${a.done ? "x" : " "}] ${a.task}${extra ? ` (${extra})` : ""}`);
    }
  }
  if (m.bookmarks.length) out.push("", "BOOKMARKS", ...m.bookmarks.map((b) => `${b.time}  ${b.label}`));
  if (m.segments.length || m.plainTranscript) {
    out.push("", "TRANSCRIPT");
    if (m.plainTranscript) out.push(m.plainTranscript);
    for (const s of m.segments) out.push(`[${s.time}] ${s.speaker ? `${s.speaker}: ` : ""}${s.text}`);
  }
  return `${out.join("\n").trim()}\n`;
}

/** Escapes characters that would change Markdown formatting. */
export function escapeMd(s: string): string {
  return s.replace(/([\\`*_[\]<>#|])/g, "\\$1");
}

export function toMarkdown(m: ExportModel): string {
  const out: string[] = [`# ${escapeMd(m.title)}`];
  if (m.meta.length) out.push("", `_${m.meta.map(escapeMd).join(" · ")}_`);
  if (m.summary) out.push("", "## Summary", "", escapeMd(m.summary));
  if (m.keyPoints.length) out.push("", "## Key points", "", ...m.keyPoints.map((k) => `- ${escapeMd(k)}`));
  if (m.actionItems.length) {
    out.push("", "## Action items", "");
    for (const a of m.actionItems) {
      const extra = actionSuffix(a);
      out.push(`- [${a.done ? "x" : " "}] ${escapeMd(a.task)}${extra ? ` — ${escapeMd(extra)}` : ""}`);
    }
  }
  if (m.bookmarks.length) out.push("", "## Bookmarks", "", ...m.bookmarks.map((b) => `- **${b.time}** ${escapeMd(b.label)}`));
  if (m.segments.length || m.plainTranscript) {
    out.push("", "## Transcript", "");
    if (m.plainTranscript) out.push(escapeMd(m.plainTranscript), "");
    for (const s of m.segments) out.push(`**[${s.time}]${s.speaker ? ` ${escapeMd(s.speaker)}` : ""}:** ${escapeMd(s.text)}`, "");
  }
  return `${out.join("\n").trim()}\n`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Simple semantic HTML for the clipboard, so Notes / Google Docs keep headings and lists. */
export function toHtml(m: ExportModel): string {
  const e = escapeHtml;
  const dir = (s: string) => (isRtlText(s) ? ' dir="rtl"' : "");
  const out: string[] = [`<h1${dir(m.title)}>${e(m.title)}</h1>`];
  if (m.meta.length) out.push(`<p><em>${e(m.meta.join(" · "))}</em></p>`);
  if (m.summary) out.push("<h2>Summary</h2>", `<p${dir(m.summary)}>${e(m.summary)}</p>`);
  if (m.keyPoints.length) out.push("<h2>Key points</h2>", `<ul>${m.keyPoints.map((k) => `<li${dir(k)}>${e(k)}</li>`).join("")}</ul>`);
  if (m.actionItems.length) {
    out.push(
      "<h2>Action items</h2>",
      `<ul>${m.actionItems
        .map((a) => {
          const extra = actionSuffix(a);
          return `<li${dir(a.task)}>${a.done ? "☑" : "☐"} ${e(a.task)}${extra ? ` <em>(${e(extra)})</em>` : ""}</li>`;
        })
        .join("")}</ul>`,
    );
  }
  if (m.bookmarks.length) out.push("<h2>Bookmarks</h2>", `<ul>${m.bookmarks.map((b) => `<li><strong>${e(b.time)}</strong> ${e(b.label)}</li>`).join("")}</ul>`);
  if (m.segments.length || m.plainTranscript) {
    out.push("<h2>Transcript</h2>");
    if (m.plainTranscript) out.push(`<p${dir(m.plainTranscript)}>${e(m.plainTranscript)}</p>`);
    for (const s of m.segments) out.push(`<p${dir(s.text)}><strong>[${e(s.time)}]${s.speaker ? ` ${e(s.speaker)}` : ""}:</strong> ${e(s.text)}</p>`);
  }
  return out.join("\n");
}

/* ───────────── .docx paragraph model (rendered by docx-export.ts) ───────────── */

export type DocBlock =
  | { kind: "title"; text: string }
  | { kind: "meta"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string; rtl: boolean }
  | { kind: "bullet"; text: string; rtl: boolean }
  | { kind: "check"; text: string; done: boolean; extra: string; rtl: boolean }
  | { kind: "segment"; time: string; speaker: string | null; text: string; rtl: boolean };

export function docBlocks(m: ExportModel): DocBlock[] {
  const b: DocBlock[] = [{ kind: "title", text: m.title }];
  if (m.meta.length) b.push({ kind: "meta", text: m.meta.join(" · ") });
  if (m.summary) b.push({ kind: "heading", text: "Summary" }, { kind: "paragraph", text: m.summary, rtl: isRtlText(m.summary) });
  if (m.keyPoints.length) {
    b.push({ kind: "heading", text: "Key points" });
    for (const k of m.keyPoints) b.push({ kind: "bullet", text: k, rtl: isRtlText(k) });
  }
  if (m.actionItems.length) {
    b.push({ kind: "heading", text: "Action items" });
    for (const a of m.actionItems) b.push({ kind: "check", text: a.task, done: a.done, extra: actionSuffix(a), rtl: isRtlText(a.task) });
  }
  if (m.bookmarks.length) {
    b.push({ kind: "heading", text: "Bookmarks" });
    for (const k of m.bookmarks) b.push({ kind: "bullet", text: `${k.time}  ${k.label}`, rtl: isRtlText(k.label) });
  }
  if (m.segments.length || m.plainTranscript) {
    b.push({ kind: "heading", text: "Transcript" });
    if (m.plainTranscript) b.push({ kind: "paragraph", text: m.plainTranscript, rtl: isRtlText(m.plainTranscript) });
    for (const s of m.segments) b.push({ kind: "segment", time: s.time, speaker: s.speaker, text: s.text, rtl: isRtlText(s.text) });
  }
  return b;
}
