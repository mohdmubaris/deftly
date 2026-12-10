import "server-only";
import type { Settings } from "@/lib/config-schema";
import { ApiError } from "../http";
import { getSecret } from "../integrations";

export interface Segment {
  speaker: string | null;
  start: number;
  end: number;
  text: string;
}
export interface Transcript {
  text: string;
  language: string | null;
  durationSec: number | null;
  segments: Segment[];
}

const speakerLabel = (n: number | string | null | undefined) =>
  n === null || n === undefined || n === "" ? null : `Speaker ${typeof n === "number" ? n + 1 : String(n).replace(/^speaker_?/i, "").replace(/^(\d+)$/, (d) => String(Number(d) + 1))}`;

async function failIfBad(res: Response, provider: string) {
  if (res.ok) return;
  if (res.status === 401 || res.status === 403) throw new ApiError("provider_not_configured", `The ${provider} key was rejected. An admin needs to update it.`);
  if (res.status === 413) throw new ApiError("payload_too_large", "This recording is too large to transcribe.");
  const body = await res.text().catch(() => "");
  console.error(`[deftly] ${provider} transcription failed`, res.status, body.slice(0, 500));
  throw new ApiError("provider_error", `Transcription failed (${provider} HTTP ${res.status}).`);
}

async function deepgram(key: string, audio: Blob, model: string, language: string, diarize: boolean): Promise<Transcript> {
  const params = new URLSearchParams({ model: model || "nova-3", smart_format: "true", punctuate: "true", utterances: "true", diarize: String(diarize), mip_opt_out: "true" }); // opt out of Deepgram model improvement
  if (language === "auto") params.set("detect_language", "true");
  else params.set("language", language);
  const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
    method: "POST",
    headers: { Authorization: `Token ${key}`, "Content-Type": audio.type || "application/octet-stream" },
    body: audio,
    signal: AbortSignal.timeout(280_000),
  });
  await failIfBad(res, "Deepgram");
  type DG = {
    metadata?: { duration?: number };
    results?: {
      channels?: { detected_language?: string; alternatives?: { transcript?: string }[] }[];
      utterances?: { start: number; end: number; transcript: string; speaker?: number }[];
    };
  };
  const j = (await res.json()) as DG;
  const channel = j.results?.channels?.[0];
  const segments = (j.results?.utterances ?? []).map((u) => ({
    speaker: diarize ? speakerLabel(u.speaker ?? null) : null,
    start: u.start,
    end: u.end,
    text: u.transcript.trim(),
  }));
  return {
    text: channel?.alternatives?.[0]?.transcript ?? segments.map((s) => s.text).join(" "),
    language: channel?.detected_language ?? (language === "auto" ? null : language),
    durationSec: j.metadata?.duration ?? null,
    segments,
  };
}

async function openai(key: string, audio: Blob, model: string, language: string): Promise<Transcript> {
  const form = new FormData();
  form.set("file", audio, (audio as File).name || "audio.m4a");
  const m = model.startsWith("whisper") || model.startsWith("gpt-") ? model : "whisper-1";
  form.set("model", m);
  const verbose = m.startsWith("whisper");
  form.set("response_format", verbose ? "verbose_json" : "json");
  if (language !== "auto") form.set("language", language);
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(280_000),
  });
  await failIfBad(res, "OpenAI");
  const j = (await res.json()) as { text: string; language?: string; duration?: number; segments?: { start: number; end: number; text: string }[] };
  return {
    text: j.text,
    language: j.language ?? (language === "auto" ? null : language),
    durationSec: j.duration ?? null,
    segments: (j.segments ?? []).map((s) => ({ speaker: null, start: s.start, end: s.end, text: s.text.trim() })),
  };
}

async function elevenlabs(key: string, audio: Blob, model: string, language: string, diarize: boolean): Promise<Transcript> {
  const form = new FormData();
  form.set("file", audio, (audio as File).name || "audio.m4a");
  form.set("model_id", model.startsWith("scribe") ? model : "scribe_v1");
  form.set("diarize", String(diarize));
  if (language !== "auto") form.set("language_code", language);
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": key },
    body: form,
    signal: AbortSignal.timeout(280_000),
  });
  await failIfBad(res, "ElevenLabs");
  type W = { text: string; start?: number; end?: number; type?: string; speaker_id?: string };
  const j = (await res.json()) as { text: string; language_code?: string; words?: W[] };
  const segments: Segment[] = [];
  for (const w of j.words ?? []) {
    if (w.type === "audio_event") continue;
    const speaker = diarize ? speakerLabel(w.speaker_id ?? null) : null;
    const last = segments[segments.length - 1];
    if (last && last.speaker === speaker && (w.start ?? last.end) - last.end < 1.5) {
      last.text += w.text;
      last.end = w.end ?? last.end;
    } else if (w.type !== "spacing") {
      segments.push({ speaker, start: w.start ?? 0, end: w.end ?? 0, text: w.text });
    }
  }
  segments.forEach((s) => (s.text = s.text.trim()));
  const last = segments[segments.length - 1];
  return { text: j.text, language: j.language_code ?? null, durationSec: last ? last.end : null, segments };
}

export async function transcribe(settings: Settings, audio: Blob, language: string, diarize: boolean): Promise<Transcript> {
  const provider = settings.ai.transcriptionProvider;
  const key = await getSecret(provider);
  if (!key) throw new ApiError("provider_not_configured", "Transcription isn't set up yet. An admin needs to add a provider key.");
  try {
    if (provider === "deepgram") return await deepgram(key, audio, settings.ai.transcriptionModel, language, diarize);
    if (provider === "elevenlabs") return await elevenlabs(key, audio, settings.ai.transcriptionModel, language, diarize);
    return await openai(key, audio, settings.ai.transcriptionModel, language);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("[deftly] transcription error", e);
    throw new ApiError("provider_error", "The transcription service is unreachable right now.");
  }
}
