import { Sparkle } from "./ai-badge";
import type { EmojiName } from "@/lib/emoji";

type Kind = "doc" | "plan" | "compress" | "cutout" | "qr" | "notes";

const KIND: Partial<Record<EmojiName, Kind>> = {
  robot: "doc", page: "doc", memo: "doc", sparkles: "doc",
  gem: "plan", crown: "plan", cool: "plan",
  rocket: "compress", clamp: "compress",
  starstruck: "cutout", scissors: "cutout", camera: "cutout",
  phone: "qr",
  notepad: "notes", alarm: "notes", mic: "notes",
};

/** Small product moments drawn in code for promo banners. Flat, neutral, one accent. */
export function BannerArt({ emoji, inverted }: { emoji: EmojiName; inverted?: boolean }) {
  const kind = KIND[emoji] ?? "doc";
  const sheet = inverted ? "bg-white/95 text-[#1c1a17]" : "bg-surface text-ink border border-line";
  const line = inverted ? "bg-[#1c1a17]/12" : "bg-line-strong";
  const card = `relative w-full max-w-[300px] rounded-[12px] p-4 shadow-[0_12px_28px_rgb(0_0_0/0.10)] ${sheet}`;

  if (kind === "doc")
    return (
      <div className={card}>
        <p className="readout !text-inherit opacity-60">invoice-0142.pdf · page 3</p>
        <div className="mt-3 space-y-1.5" aria-hidden>
          {[90, 76, 84, 60].map((w, i) => <div key={i} className={`h-1.5 rounded-full ${line}`} style={{ width: `${w}%` }} />)}
        </div>
        <div className="mt-4 rounded-[8px] bg-[#1c1a17]/5 p-2.5 text-[13px] leading-5">
          <span className="flex items-center gap-1 text-xs opacity-60"><Sparkle className="h-3 w-3" /> Answer</span>
          Total due is AED 1,284.50, payable by 30 Dec
        </div>
      </div>
    );
  if (kind === "plan")
    return (
      <div className={card}>
        <div className="flex items-baseline justify-between">
          <span className="text-sm">AI credits</span>
          <span className="tabular text-sm">142 / 200</span>
        </div>
        <div className={`mt-3 h-2 overflow-hidden rounded-full ${line}`}>
          <div className="anim-fill h-full w-[71%] rounded-full bg-accent" />
        </div>
        <p className="readout mt-3 !text-inherit opacity-60">Refills 1 Jan · Plus $1.99/mo</p>
      </div>
    );
  if (kind === "compress")
    return (
      <div className={card}>
        <p className="text-sm">holiday-clip.mp4</p>
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-2"><div className={`h-2 w-full rounded-full ${line}`} /><span className="readout w-16 shrink-0 text-end !text-inherit opacity-60">48.2 MB</span></div>
          <div className="flex items-center gap-2"><div className="anim-shrink h-2 w-full rounded-full bg-accent" /><span className="readout w-16 shrink-0 text-end !text-inherit">15.6 MB</span></div>
        </div>
        <p className="readout mt-3 !text-inherit opacity-60">Fits WhatsApp’s 16 MB limit</p>
      </div>
    );
  if (kind === "cutout")
    return (
      <div className={`${card} !p-3`}>
        <div
          className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-[8px]"
          style={{ backgroundColor: "#fff", backgroundImage: "conic-gradient(#ebe7e1 25%, transparent 0 50%, #ebe7e1 0 75%, transparent 0)", backgroundSize: "16px 16px" }}
          aria-hidden
        >
          <div className="absolute bottom-[18%] h-2 w-24 rounded-[50%] bg-black/15 blur-[3px]" />
          <div className="relative flex animate-float flex-col items-center [animation-duration:5s]">
            <div className="h-5 w-6 rounded-t-[4px] bg-[#3f3a33]" />
            <div className="h-20 w-16 rounded-[14px] bg-[#c8283a]" />
          </div>
        </div>
        <p className="readout mt-2 !text-inherit opacity-60">bottle.jpg → bottle.png</p>
      </div>
    );
  if (kind === "qr")
    return (
      <div className={`${card} flex items-center gap-4`}>
        <svg viewBox="0 0 21 21" className="h-20 w-20 shrink-0" aria-hidden shapeRendering="crispEdges">
          {QR.map((row, y) => [...row].map((c, x) => (c === "1" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" /> : null)))}
        </svg>
        <div>
          <p className="text-sm">Home Wi-Fi</p>
          <p className="readout mt-1 !text-inherit opacity-60">WPA2 · scan to join</p>
        </div>
      </div>
    );
  return (
    <div className={card}>
      <p className="text-sm">Team sync · 18 min</p>
      <ul className="mt-3 space-y-2 text-[13px]">
        {["Send the deck to Sara", "Book venue for 14 Jan", "Review Q4 budget"].map((t) => (
          <li key={t} className="flex items-center gap-2">
            <span className={`h-3.5 w-3.5 shrink-0 rounded-[4px] border ${inverted ? "border-[#1c1a17]/30" : "border-line-strong"}`} />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

// A fixed, decorative QR-like pattern (finder squares + noise). Not a scannable code.
const QR = [
  "111111101011001111111", "100000101100101000001", "101110100110101011101", "101110101011001011101", "101110100101101011101",
  "100000101010001000001", "111111101010101111111", "000000000110100000000", "110101111001011010110", "001011000111010101001",
  "101100110100111001110", "010011001011000110101", "111010110101101011011", "000000001100110101000", "111111101011011001101",
  "100000100110100110010", "101110101101011011111", "101110100010110100101", "101110101111001011010", "100000100100110101101",
  "111111101011010010011",
];
