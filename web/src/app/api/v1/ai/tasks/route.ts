import { textCredits } from "@/lib/ai-pricing";
import { extractTasks } from "@/lib/server/ai/tasks";
import { requireUser } from "@/lib/server/auth";
import { parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { tasksRequestSchema, tasksResponseSchema } from "@/lib/notes-tasks";

export const maxDuration = 120;

/**
 * POST /api/v1/ai/tasks — transcript or typed text → suggested to-dos (1 AI credit).
 * Nothing is stored: the text goes to the AI provider and the result comes straight back.
 */
export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("summaries", "notes");
  const body = parseWith(tasksRequestSchema, await readJson(req, 200_000));
  const now = body.now ? new Date(body.now) : new Date();
  // A client clock wildly off from ours is ignored (resolving "tomorrow" against a bogus date helps no one).
  const safeNow = Math.abs(now.getTime() - Date.now()) > 2 * 86_400_000 ? new Date() : now;
  const result = await withAiCredits(user, settings, textCredits(body.text, settings.ai.credits.text), "notes.tasks", () => extractTasks(settings, body.text, { timeZone: body.timeZone, now: safeNow, locale: body.locale }));
  return Response.json(tasksResponseSchema.parse(result));
});
