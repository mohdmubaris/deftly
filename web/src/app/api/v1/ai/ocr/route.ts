import { ocrImage } from "@/lib/server/ai/anthropic";
import { requireUser } from "@/lib/server/auth";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { ocrSchema } from "@/lib/validation";

export const maxDuration = 120;

export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("aiOcr", "scanner");
  const body = parseWith(ocrSchema, await readJson(req, 7_500_000));
  const base64 = body.image.replace(/^data:[^,]+,/, "");
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64)) throw new ApiError("invalid_request", "image must be base64.");
  if (Buffer.byteLength(base64, "base64") > 5 * 1024 * 1024) throw new ApiError("payload_too_large", "Images can be up to 5 MB.");
  return Response.json(await withAiCredits(user, settings, settings.ai.credits.ocr, undefined, () => ocrImage(settings, base64, body.mediaType, body.languages)));
});
