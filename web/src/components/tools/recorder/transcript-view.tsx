"use client";
import { Check, Pencil, Search, X } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils/cn";
import { formatTimestamp } from "./recorder-utils";
import { countMatches, displaySpeaker, highlightParts, searchSegments, speakerColors, speakersOf, type SpeakerNames, type TranscriptResult } from "./transcript";

const chipStyle = (color: string): CSSProperties => ({ color, backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)`, borderColor: `color-mix(in oklab, ${color} 30%, transparent)` });

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((p, i) =>
        p.match ? (
          <mark key={i} className="rounded-[4px] bg-accent/20 px-0.5 text-ink">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** A speaker chip that turns into an inline input to rename that speaker everywhere. */
function SpeakerChip({ label, names, color, onRename, compact }: { label: string; names: SpeakerNames; color: string; onRename: (label: string, name: string) => void; compact?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  // Set once the edit is closed by Enter/Escape/buttons so the trailing blur doesn't save again (or after a cancel).
  const closedRef = useRef(false);
  const shown = displaySpeaker(label, names) ?? label;
  if (editing) {
    const close = (save: boolean) => {
      if (closedRef.current) return;
      closedRef.current = true;
      if (save) onRename(label, draft);
      setEditing(false);
    };
    return (
      <span className="inline-flex items-center gap-1">
        <Input
          autoFocus
          value={draft}
          maxLength={40}
          aria-label={`New name for ${label}`}
          data-testid="rec-speaker-input"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") close(true);
            if (e.key === "Escape") close(false);
          }}
          onBlur={() => close(true)}
          className="h-8 w-36 rounded-full px-3 text-sm"
        />
        <button type="button" aria-label="Save name" onMouseDown={(e) => e.preventDefault()} onClick={() => close(true)} className="grid h-8 w-8 place-items-center rounded-full text-success hover:bg-surface-2">
          <Check className="h-4 w-4" />
        </button>
        <button type="button" aria-label="Cancel rename" onMouseDown={(e) => e.preventDefault()} onClick={() => close(false)} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-surface-2">
          <X className="h-4 w-4" />
        </button>
      </span>
    );
  }
  return (
    <button
      type="button"
      data-testid="rec-speaker-chip"
      onClick={() => {
        closedRef.current = false;
        setDraft(shown);
        setEditing(true);
      }}
      aria-label={`${shown} — rename speaker`}
      title="Rename speaker"
      style={chipStyle(color)}
      className={cn("group inline-flex max-w-[14rem] items-center gap-1 rounded-full border font-semibold transition hover:brightness-110", compact ? "h-6 px-2 text-xs" : "h-8 px-3 text-sm")}
    >
      <span className="truncate" dir="auto">
        {shown}
      </span>
      <Pencil className={cn("shrink-0 opacity-60 group-hover:opacity-100", compact ? "h-3 w-3" : "h-3.5 w-3.5")} />
    </button>
  );
}

export function TranscriptView({
  transcript,
  names,
  onRename,
  onSeek,
  currentTime,
}: {
  transcript: TranscriptResult;
  names: SpeakerNames;
  onRename: (label: string, name: string) => void;
  onSeek: (t: number) => void;
  currentTime: number;
}) {
  const [query, setQuery] = useState("");
  const colors = useMemo(() => speakerColors(transcript.segments), [transcript.segments]);
  const speakers = useMemo(() => speakersOf(transcript.segments), [transcript.segments]);
  const visible = useMemo(() => searchSegments(transcript.segments, query, names), [transcript.segments, query, names]);
  const matches = useMemo(() => countMatches(transcript.segments, query), [transcript.segments, query]);
  const active = useMemo(() => {
    let idx = -1;
    transcript.segments.forEach((s, i) => {
      if (s.start <= currentTime + 0.05) idx = i;
    });
    return idx;
  }, [transcript.segments, currentTime]);

  return (
    <div className="space-y-4" data-testid="rec-transcript">
      {speakers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-2">Speakers — tap to rename:</span>
          {speakers.map((label) => (
            <SpeakerChip key={label} label={label} names={names} color={colors[label]} onRename={onRename} />
          ))}
        </div>
      )}

      {transcript.segments.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the transcript"
            aria-label="Search the transcript"
            data-testid="rec-search"
            className="ps-10"
          />
          {query.trim() && (
            <span className="pointer-events-none absolute end-10 top-1/2 -translate-y-1/2 text-xs text-ink-3" aria-live="polite">
              {matches} {matches === 1 ? "match" : "matches"}
            </span>
          )}
        </div>
      )}

      {transcript.segments.length === 0 ? (
        <p dir="auto" className="whitespace-pre-wrap rounded-[12px] bg-surface-2 p-4 leading-relaxed text-ink">
          {transcript.text || "No speech was found in this recording 🤫"}
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-[12px] bg-surface-2 p-4 text-center text-sm text-ink-2">🔍 Nothing matches “{query.trim()}”.</p>
      ) : (
        <ol className="max-h-[32rem] space-y-1 overflow-y-auto pe-1" aria-label="Transcript">
          {visible.map((i) => {
            const s = transcript.segments[i];
            const prev = transcript.segments[i - 1];
            const showSpeaker = s.speaker && (query.trim() || !prev || prev.speaker !== s.speaker);
            return (
              <li key={i} className={cn("rounded-[12px] px-3 py-2.5 transition-colors", i === active ? "bg-accent/8" : "hover:bg-surface-2")}>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSeek(s.start)}
                    data-testid="rec-seek"
                    aria-label={`Play from ${formatTimestamp(s.start)}`}
                    className="rounded-full bg-surface-2 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-ink-2 transition hover:bg-accent hover:text-accent-ink"
                  >
                    {formatTimestamp(s.start)}
                  </button>
                  {showSpeaker && s.speaker && <SpeakerChip compact label={s.speaker} names={names} color={colors[s.speaker]} onRename={onRename} />}
                </div>
                <p dir="auto" className="mt-1 leading-relaxed text-ink">
                  <Highlighted text={s.text} query={query} />
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
