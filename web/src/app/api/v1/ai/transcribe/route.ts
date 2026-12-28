import { transcribe } from "@/lib/server/ai/transcribe";
import { requireUser } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { chargeOverage, consumeAiQuota, transcriptionCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { readUpload } from "@/lib/server/upload";

export const maxDuration = 300;

const AUDIO = /^(audio\/|video\/mp4|video\/webm|application\/ogg)|\.(m4a|mp3|wav|webm|ogg|oga|mp4|aac|flac)$/;

export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("transcription", "recorder");
  const { file, form } = await readUpload(req, "audio", settings.limits.maxUploadMb, AUDIO);
  const language = String(form.get("language") ?? "auto").trim() || "auto";
  const lang = /^(auto|[a-z]{2,3}(-[A-Za-z]{2,4})?)$/.test(language) ? language : "auto";
  const diarize = String(form.get("diarize") ?? "true") !== "false";
  // 1 credit per started 10 minutes. Charge the client's estimate up front, then settle on the real duration.
  const charged = transcriptionCredits(Number(form.get("durationSec") ?? 0));
  await consumeAiQuota(user, settings, charged);
  const result = await transcribe(settings, file, lang, diarize);
  const actual = result.durationSec ? transcriptionCredits(result.durationSec) : charged;
  // Secu28: the real length always counts, even past the limit, so an under-reported length can't get free minutes (CWE-770).
  if (actual > charged) await chargeOverage(user, settings, actual - charged);
  return Response.json({ ...result, creditsUsed: Math.max(actual, charged) });
});
