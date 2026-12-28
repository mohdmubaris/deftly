import { suggestFormValues } from "@/lib/server/ai/anthropic";
import { requireUser } from "@/lib/server/auth";
import { parseWith, readJson, route } from "@/lib/server/http";
import { consumeAiQuota } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { formFillSchema } from "@/lib/validation";

export const maxDuration = 120;

export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("aiFormFill", "scanner");
  const body = parseWith(formFillSchema, await readJson(req, 500_000));
  await consumeAiQuota(user, settings);
  return Response.json({ values: await suggestFormValues(settings, body.fields, body.profile) });
});
