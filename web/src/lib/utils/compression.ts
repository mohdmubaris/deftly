export interface SizePreset {
  id: "whatsapp" | "email" | "small" | "custom";
  label: string;
  /** Target size in bytes; null means "relative" (small = ~40% of the original). */
  targetBytes: number | null;
}

export const MB = 1024 * 1024;

export const SIZE_PRESETS: SizePreset[] = [
  { id: "whatsapp", label: "Fit under 16 MB (WhatsApp)", targetBytes: 16 * MB },
  { id: "email", label: "Email (25 MB)", targetBytes: 25 * MB },
  { id: "small", label: "Small (≈ 40%)", targetBytes: null },
  { id: "custom", label: "Custom size", targetBytes: null },
];

/** Resolve the byte budget for a file. A 3% margin keeps us safely under hard limits. */
export function targetBytesFor(preset: SizePreset["id"], originalBytes: number, customMb?: number): number {
  const margin = 0.97;
  switch (preset) {
    case "whatsapp":
      return Math.floor(16 * MB * margin);
    case "email":
      return Math.floor(25 * MB * margin);
    case "small":
      return Math.floor(originalBytes * 0.4);
    case "custom":
      return Math.floor(Math.max(0.1, customMb ?? 10) * MB * margin);
  }
}

export interface VideoPlan {
  videoBitrate: number;
  audioBitrate: number;
  /** Output width (keeps aspect); undefined = keep original. */
  width?: number;
  feasible: boolean;
}

/**
 * Bitrate budget so that (video + audio) * duration fits targetBytes, with 4% container overhead.
 * Lowers resolution when the bitrate would be too low for the source resolution to look good.
 */
export function planVideo(durationSec: number, targetBytes: number, sourceWidth: number, sourceHeight: number): VideoPlan {
  const duration = Math.max(1, durationSec);
  const totalBits = targetBytes * 8 * 0.96;
  const totalBitrate = totalBits / duration;
  const audioBitrate = totalBitrate > 600_000 ? 128_000 : totalBitrate > 200_000 ? 96_000 : 64_000;
  const videoBitrate = Math.floor(totalBitrate - audioBitrate);
  const feasible = videoBitrate >= 100_000;
  const longEdge = Math.max(sourceWidth, sourceHeight);
  // Rough quality floor: ~0.07 bits per pixel per frame at 30 fps.
  const ladder = [longEdge, ...[2160, 1440, 1280, 960, 720, 540, 480, 360].filter((e) => e < longEdge)];
  let target = longEdge;
  for (const edge of ladder) {
    const pixels = (edge / longEdge) ** 2 * sourceWidth * sourceHeight;
    if (videoBitrate / (pixels * 30) >= 0.07) {
      target = edge;
      break;
    }
    target = edge;
  }
  const scale = target / longEdge;
  const width = scale < 1 ? Math.round((sourceWidth * scale) / 2) * 2 : undefined;
  return { videoBitrate: Math.max(videoBitrate, 100_000), audioBitrate, width, feasible };
}
