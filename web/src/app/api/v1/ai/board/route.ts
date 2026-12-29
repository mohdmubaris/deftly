import { textCredits } from "@/lib/ai-pricing";
import { boardAiRequest } from "@/lib/boards/model";
import { boardAi } from "@/lib/server/ai/boards";
import { requireUser } from "@/lib/server/auth";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";

export const maxDuration = 120;

/** POST /api/v1/ai/board: spreadsheet, to-dos, summary, ideas, writing or a whole board from someone's cards. Nothing is stored. */
export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true });
  const settings = await requireFeature("aiBoards", "notes");
  const { action, text, ask } = parseWith(boardAiRequest, await readJson(req, 500_000));
  const needsAsk = action === "write" || action === "board";
  if (needsAsk ? !ask.trim() : !text.trim()) throw new ApiError("invalid_request", needsAsk ? "Say what you'd like first." : "Add some notes or to-dos first.");
  const credits = textCredits(text + ask, settings.ai.credits.text);
  return Response.json(await withAiCredits(user, settings, credits, "boards.ai", () => boardAi(settings, action, text, ask.trim())));
});
