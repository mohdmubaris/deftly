import { textCredits } from "@/lib/ai-pricing";
import { suggestFormValues } from "@/lib/server/ai/anthropic";
import { requireUser } from "@/lib/server/auth";
import { parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { formFillSchema } from "@/lib/validation";

export const maxDuration = 120;

export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("aiFormFill", "scanner");
  const body = parseWith(formFillSchema, await readJson(req, 500_000));
  const credits = textCredits(JSON.stringify(body), settings.ai.credits.text);
  return Response.json({ values: await withAiCredits(user, settings, credits, undefined, () => suggestFormValues(settings, body.fields, body.profile)) });
});
