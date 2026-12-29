"use client";
import type { VideoCodec } from "mediabunny";
import { decodeAny, probeFormat } from "@/components/tools/converter/decode";
import { canvasToBlob } from "@/lib/client/files";
import { planVideo } from "@/lib/utils/compression";
import { fitToBudget, scaleToMaxEdge } from "./budget";
import { explainDiscard, IMAGE_FORMATS, type DiscardReason, type ImageFormat } from "./logic";

/** An error whose message is safe to show as-is ("skip this file because…"). */
export class SkipError extends Error {
  name = "SkipError";
}

/** Re-encodes an image (canvas strips EXIF), searching quality/size to fit `target` bytes. */
export async function compressImage(file: File, target: number, format: ImageFormat, maxEdge: number | null, signal?: AbortSignal): Promise<{ blob: Blob; fits: boolean }> {
  let img;
  try {
    const fmt = await probeFormat(file);
    if (fmt === "svg" || fmt === "pdf") throw new SkipError(fmt === "svg" ? "SVGs are already tiny vector files, so there's nothing to compress." : "Not an image.");
    img = await decodeAny(file, fmt);
  } catch (e) {
    if (e instanceof SkipError) throw e;
    throw new SkipError(/\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type) ? "This HEIC photo couldn't be opened here. Try Safari, or the Snapdeft app." : "This image can't be opened in this browser.");
  }
  try {
    const base = scaleToMaxEdge(img.width, img.height, maxEdge);
    const mime = IMAGE_FORMATS[format].mime;
    const canvases = new Map<number, HTMLCanvasElement>();
    const draw = (s: number) => {
      let c = canvases.get(s);
      if (!c) {
        c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(base.w * s));
        c.height = Math.max(1, Math.round(base.h * s));
        const ctx = c.getContext("2d")!;
        if (format === "jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, c.width, c.height);
        }
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img.source, 0, 0, c.width, c.height);
        canvases.set(s, c);
      }
      return c;
    };
    const r = await fitToBudget((q, s) => canvasToBlob(draw(s), mime, q), target, { minQ: 0.4, maxQ: 0.9, signal });
    canvases.forEach((c) => (c.width = c.height = 0));
    return { blob: r.result, fits: r.fits };
  } finally {
    img.close();
  }
}

export interface VideoJob {
  promise: Promise<{ blob: Blob; note?: string }>;
  cancel: () => void;
}

/** Transcodes a video to MP4 (H.264/AAC when the browser can) sized to fit `target` bytes. */
export function compressVideo(file: File, target: number, onProgress: (p: number) => void): VideoJob {
  let cancel = () => {};
  let cancelled = false;
  const promise = (async () => {
    if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") {
      throw new SkipError("This browser can't compress video. Use a recent Chrome, Edge or Safari — or the Snapdeft app.");
    }
    const mb = await import("mediabunny");
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
    let video;
    let duration;
    try {
      video = await input.getPrimaryVideoTrack();
      duration = await input.computeDuration();
    } catch {
      throw new SkipError("This video format isn't supported in the browser.");
    }
    if (!video) throw new SkipError("No video found in this file.");
    const plan = planVideo(duration, target, video.displayWidth, video.displayHeight);
    if (!plan.feasible) throw new SkipError(`Too long to fit at watchable quality (${Math.round(duration / 60)} min). Try "Small" or trim it first.`);
    const width = plan.width ?? Math.round(video.displayWidth / 2) * 2;
    const height = Math.round((video.displayHeight * (width / video.displayWidth)) / 2) * 2;
    const format = new mb.Mp4OutputFormat();
    const order: VideoCodec[] = ["avc", "hevc", "vp9", "av1"];
    const supported = format.getSupportedVideoCodecs();
    const vCodec = await mb.getFirstEncodableVideoCodec(order.filter((c) => supported.includes(c)), {
      width,
      height,
      bitrate: plan.videoBitrate,
    });
    if (!vCodec) throw new SkipError(explainDiscard("no_encodable_target_codec", "video"));
    const aCodec = await mb.getFirstEncodableAudioCodec(["aac", "opus"], { bitrate: plan.audioBitrate });
    const target_ = new mb.BufferTarget();
    const output = new mb.Output({ format, target: target_ });
    const conversion = await mb.Conversion.init({
      input,
      output,
      video: { codec: vCodec, width, height, fit: "fill", quality: new mb.Quality({ bitrate: plan.videoBitrate }), forceTranscode: true },
      audio: aCodec ? { codec: aCodec, quality: new mb.Quality({ bitrate: plan.audioBitrate }), forceTranscode: true } : { discard: true },
      showWarnings: false,
    });
    const videoDropped = conversion.discardedTracks.find((d) => d.track.type === "video");
    if (!conversion.isValid || videoDropped) {
      throw new SkipError(explainDiscard((videoDropped?.reason ?? conversion.discardedTracks[0]?.reason ?? "no_encodable_target_codec") as DiscardReason, "video"));
    }
    cancel = () => {
      cancelled = true;
      void conversion.cancel();
    };
    if (cancelled) cancel();
    conversion.onProgress = (p) => onProgress(p);
    await conversion.execute();
    const buf = target_.buffer;
    if (!buf) throw new Error("The video couldn't be finished.");
    const audioDropped = !aCodec || conversion.discardedTracks.some((d) => d.track.type === "audio");
    return { blob: new Blob([buf], { type: "video/mp4" }), note: audioDropped ? "Sound was removed — your browser can't encode it." : undefined };
  })();
  return {
    promise,
    cancel: () => {
      cancelled = true;
      cancel();
    },
  };
}

/** Zips results without re-compressing (media is already compressed). */
export async function zipBlobs(entries: { name: string; blob: Blob }[]): Promise<Blob> {
  const { zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  for (const e of entries) files[e.name] = new Uint8Array(await e.blob.arrayBuffer());
  return new Blob([zipSync(files, { level: 0 })], { type: "application/zip" });
}
