import { summarizeTranscript } from "@/lib/server/ai/anthropic";
import { requireUser } from "@/lib/server/auth";
import { parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { textCredits } from "@/lib/ai-pricing";
import { summarizeSchema } from "@/lib/validation";

export const maxDuration = 300;

export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("summaries", "recorder");
  const body = parseWith(summarizeSchema, await readJson(req, 3_000_000));
  // Speaker-labelled lines give the model ownership context for action items.
  const transcript = body.segments?.some((s) => s.speaker)
    ? body.segments.map((s) => `${s.speaker ?? "Speaker"}: ${s.text}`).join("\n").slice(0, 200_000)
    : body.transcript;
  return Response.json(await withAiCredits(user, settings, textCredits(transcript, settings.ai.credits.text), undefined, () => summarizeTranscript(settings, transcript, body.kind)));
});
