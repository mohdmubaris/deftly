import { generateBackground } from "@/lib/server/ai/images";
import { requireUser } from "@/lib/server/auth";
import { parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { generateBackgroundSchema } from "@/lib/validation";

export const maxDuration = 180;

export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("aiBackgrounds", "background");
  const body = parseWith(generateBackgroundSchema, await readJson(req, 20_000));
  const image = await withAiCredits(user, settings, settings.ai.credits.background, undefined, () => generateBackground(settings, body.prompt, body.style, body.size));
  return Response.json({ image, mediaType: "image/png" });
});
