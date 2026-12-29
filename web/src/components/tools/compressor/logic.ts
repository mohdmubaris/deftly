/** Pure helpers for the compressor (unit-tested). */

export type MediaKind = "image" | "video" | "pdf";

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|3gp|ts)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif|tiff?)$/i;

export function kindOf(file: { name: string; type: string }): MediaKind | null {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf";
  if (file.type.startsWith("video/") || VIDEO_EXT.test(file.name)) return "video";
  if (file.type.startsWith("image/") || IMAGE_EXT.test(file.name)) return "image";
  return null;
}

export type ImageFormat = "jpeg" | "webp";
export const IMAGE_FORMATS: Record<ImageFormat, { mime: string; ext: string; label: string }> = {
  jpeg: { mime: "image/jpeg", ext: "jpg", label: "JPG" },
  webp: { mime: "image/webp", ext: "webp", label: "WebP" },
};

/** "holiday.MOV" + "mp4" → "holiday (compressed).mp4" */
export function compressedName(name: string, ext: string): string {
  const base = name.replace(/\.[^./\\]+$/, "") || "file";
  return `${base} (compressed).${ext}`;
}

/** De-duplicates names for a zip: a.jpg, a.jpg → a.jpg, a (2).jpg */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const key = n.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (!count) return n;
    const m = n.match(/^(.*?)(\.[^.]+)?$/)!;
    let candidate = `${m[1]} (${count + 1})${m[2] ?? ""}`;
    while (seen.has(candidate.toLowerCase())) candidate = `${m[1]} (${Math.random().toString(36).slice(2, 6)})${m[2] ?? ""}`;
    seen.set(candidate.toLowerCase(), 1);
    return candidate;
  });
}

export type DiscardReason =
  | "discarded_by_user"
  | "max_track_count_reached"
  | "max_track_count_of_type_reached"
  | "unknown_source_codec"
  | "undecodable_source_codec"
  | "no_encodable_target_codec"
  | "cannot_copy"
  | "unknown_maximum_packet_count";

/** Plain-English explanation for why the browser can't convert a video track. */
export function explainDiscard(reason: DiscardReason, track: "video" | "audio"): string {
  switch (reason) {
    case "unknown_source_codec":
    case "undecodable_source_codec":
      return track === "video"
        ? "Your browser can't decode this video's format (often HEVC/H.265 from iPhones on Firefox or older Windows). Try Chrome, Edge or Safari — or the Snapdeft app."
        : "Your browser can't decode this video's sound.";
    case "no_encodable_target_codec":
      return "Your browser can't create MP4 video. Try a recent Chrome, Edge or Safari — or the Snapdeft app.";
    default:
      return "This video couldn't be converted in the browser.";
  }
}

/** Percentage of work done across a queue: finished items count 1, the current one its progress. */
export function queueProgress(done: number, current: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, (done + Math.max(0, Math.min(1, current))) / total));
}
