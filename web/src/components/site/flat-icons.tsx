import type { ReactNode } from "react";
import type { ToolId } from "@/lib/tools";

/**
 * Snapdeft's own 2D flat icons: two tones of one colour, no outlines, no gradients. The part with an
 * `fi-…` class is the one that moves (globals.css), showing what the tool does.
 */
export type GlyphProps = { className?: string; strokeWidth?: number };
const glyph = (children: ReactNode) =>
  function Glyph({ className }: GlyphProps) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
        {children}
      </svg>
    );
  };
const back = { opacity: 0.45 };

export const TOOL_GLYPHS: Record<ToolId, (p: GlyphProps) => ReactNode> = {
  scanner: glyph(
    <>
      <rect x="5" y="2" width="14" height="20" rx="3" {...back} />
      <rect x="8" y="5.5" width="5" height="1.8" rx="0.9" />
      <rect x="8" y="16.5" width="8" height="1.8" rx="0.9" />
      <rect x="2" y="10.9" width="20" height="2.2" rx="1.1" className="fi-scan" />
    </>,
  ),
  qr: glyph(
    <>
      <rect x="2.5" y="2.5" width="8.5" height="8.5" rx="2.4" {...back} />
      <rect x="13" y="2.5" width="8.5" height="8.5" rx="2.4" {...back} />
      <rect x="2.5" y="13" width="8.5" height="8.5" rx="2.4" {...back} />
      <rect x="5" y="5" width="3.5" height="3.5" rx="1" />
      <rect x="15.5" y="5" width="3.5" height="3.5" rx="1" />
      <rect x="5" y="15.5" width="3.5" height="3.5" rx="1" />
      <g className="fi-pop">
        <rect x="13" y="13" width="3.6" height="3.6" rx="1" />
        <rect x="17.9" y="17.9" width="3.6" height="3.6" rx="1" />
        <rect x="17.9" y="13" width="3.6" height="2.4" rx="1" />
        <rect x="13" y="19.1" width="2.4" height="2.4" rx="1" />
      </g>
    </>,
  ),
  background: glyph(
    <>
      <path d="M5.5 2H12v10H2V5.5A3.5 3.5 0 0 1 5.5 2ZM12 12h10v6.5a3.5 3.5 0 0 1-3.5 3.5H12Z" {...back} />
      <g className="fi-lift">
        <circle cx="12" cy="8.6" r="3.6" />
        <path d="M5.4 20.2a6.6 6.6 0 0 1 13.2 0c0 .5-.4.8-.8.8H6.2c-.4 0-.8-.3-.8-.8Z" />
      </g>
    </>,
  ),
  compressor: glyph(
    <>
      <rect x="3" y="10.4" width="18" height="3.2" rx="1.6" {...back} />
      <path className="fi-down" d="M10.6 1.8h2.8v3.1h2.3c.6 0 .9.7.5 1.1l-3.6 3.3a.9.9 0 0 1-1.2 0L7.8 6c-.4-.4-.1-1.1.5-1.1h2.3Z" />
      <path className="fi-up" d="M10.6 22.2h2.8v-3.1h2.3c.6 0 .9-.7.5-1.1l-3.6-3.3a.9.9 0 0 0-1.2 0L7.8 18c-.4.4-.1 1.1.5 1.1h2.3Z" />
    </>,
  ),
  recorder: glyph(
    <g className="fi-bars">
      <rect x="2" y="9" width="2.8" height="6" rx="1.4" {...back} />
      <rect x="6.3" y="6" width="2.8" height="12" rx="1.4" />
      <rect x="10.6" y="2.5" width="2.8" height="19" rx="1.4" />
      <rect x="14.9" y="6" width="2.8" height="12" rx="1.4" />
      <rect x="19.2" y="9" width="2.8" height="6" rx="1.4" {...back} />
    </g>,
  ),
  converter: glyph(
    <>
      <rect x="2" y="2" width="13.5" height="13.5" rx="3.4" {...back} />
      <path
        className="fi-lift"
        fillRule="evenodd"
        d="M11.6 8h7a3.4 3.4 0 0 1 3.4 3.4v7.2a3.4 3.4 0 0 1-3.4 3.4h-7a3.4 3.4 0 0 1-3.4-3.4v-7.2A3.4 3.4 0 0 1 11.6 8Zm-.9 11.2h8.9l-3-4.3-2.1 2.6-1.3-1.5Zm2-8.1a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"
      />
    </>,
  ),
  "pdf-editor": glyph(
    <>
      <path d="M6 2h7.5L19 7.5V19a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" {...back} />
      <rect x="6" y="17.2" width="5" height="1.8" rx="0.9" />
      <path className="fi-write" d="m19.1 8.3 2.2 2.2c.5.5.5 1.2 0 1.7l-6.6 6.6-3.6.9c-.4.1-.7-.2-.6-.6l.9-3.6 6-7.2c.5-.5 1.2-.5 1.7 0Z" />
    </>,
  ),
  notes: glyph(
    <>
      <rect x="3" y="2.5" width="18" height="19" rx="3.6" {...back} />
      <rect x="12" y="7" width="6" height="1.9" rx="0.95" />
      <rect x="12" y="15.1" width="6" height="1.9" rx="0.95" />
      <g className="fi-pop">
        <path d="M5.9 7.5a1 1 0 0 1 1.4 0l.5.5 1.5-1.6a1 1 0 0 1 1.4 1.4l-2.2 2.3a1 1 0 0 1-1.4 0L5.9 8.9a1 1 0 0 1 0-1.4Z" />
        <path d="M5.9 15.6a1 1 0 0 1 1.4 0l.5.5 1.5-1.6a1 1 0 0 1 1.4 1.4l-2.2 2.3a1 1 0 0 1-1.4 0L5.9 17a1 1 0 0 1 0-1.4Z" />
      </g>
    </>,
  ),
};

/** Flat scene for the red band: a phone, a page and a finished file. Sits on the accent colour. */
export function FlatScene({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 220" className={className} aria-hidden fill="none">
      <circle cx="172" cy="112" r="96" fill="#fff" opacity="0.1" />
      <g className="fi-float">
        <rect x="42" y="62" width="92" height="118" rx="14" fill="#fff" opacity="0.92" />
        <rect x="58" y="82" width="38" height="7" rx="3.5" fill="#1c1a17" />
        <rect x="58" y="98" width="60" height="5" rx="2.5" fill="#1c1a17" opacity="0.18" />
        <rect x="58" y="110" width="52" height="5" rx="2.5" fill="#1c1a17" opacity="0.18" />
        <rect x="58" y="122" width="58" height="5" rx="2.5" fill="#1c1a17" opacity="0.18" />
        <path d="M58 158c8-14 14-14 15-4s7 4 12-3 9 2 15 0" stroke="#c8283a" strokeWidth="4" strokeLinecap="round" />
      </g>
      <rect x="126" y="18" width="104" height="188" rx="22" fill="#1c1a17" />
      <rect x="133" y="25" width="90" height="174" rx="16" fill="#fff" />
      <rect x="162" y="31" width="32" height="8" rx="4" fill="#1c1a17" />
      {(
        [
          ["#c8283a", 54, 40],
          ["#0b6f94", 86, 30],
          ["#0e7f74", 118, 44],
          ["#8a6200", 150, 34],
        ] as const
      ).map(([c, y, w]) => (
        <g key={c}>
          <rect x="143" y={y} width="22" height="22" rx="7" fill={c} />
          <rect x="172" y={y + 4} width={w} height="5" rx="2.5" fill="#1c1a17" opacity="0.7" />
          <rect x="172" y={y + 13} width={w - 14} height="4" rx="2" fill="#1c1a17" opacity="0.2" />
        </g>
      ))}
      <g className="fi-float [animation-delay:-2.5s]">
        <circle cx="244" cy="66" r="25" fill="#fff" />
        <path d="m233 67 8 8 15-17" stroke="#c8283a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="216" y="124" width="76" height="46" rx="13" fill="#fff" opacity="0.92" />
        <rect x="229" y="138" width="34" height="6" rx="3" fill="#1c1a17" />
        <rect x="229" y="150" width="50" height="6" rx="3" fill="#c8283a" />
      </g>
    </svg>
  );
}
