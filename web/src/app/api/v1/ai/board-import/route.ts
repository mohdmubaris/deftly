import { importRequest } from "@/lib/boards/import";
import { boardImport } from "@/lib/server/ai/board-import";
import { requireUser } from "@/lib/server/auth";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";

export const maxDuration = 120;

/** POST /api/v1/ai/board-import: a board from screenshots or an export of another app. Nothing is stored. */
export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true });
  const settings = await requireFeature("aiBoards", "notes");
  if (!settings.boards.aiImport) throw new ApiError("tool_disabled", "This feature is turned off right now.");
  const body = parseWith(importRequest, await readJson(req, 17_000_000));
  if (!body.images.length && !body.text.trim()) throw new ApiError("invalid_request", "Add a screenshot or an export first.");
  return Response.json(await withAiCredits(user, settings, settings.ai.credits.boardImport, "boards.ai", () => boardImport(settings, body)));
});
