import { textCredits } from "@/lib/ai-pricing";
import { streamPdfChat } from "@/lib/server/ai/anthropic";
import { requireUser } from "@/lib/server/auth";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { withAiCredits } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { pdfChatSchema } from "@/lib/validation";

export const maxDuration = 300;

export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("aiChat", "scanner");
  const body = parseWith(pdfChatSchema, await readJson(req, 4_500_000));
  if (body.documentText.length > settings.limits.maxPdfChars) {
    throw new ApiError("payload_too_large", `This PDF has too much text (limit ${settings.limits.maxPdfChars.toLocaleString()} characters).`);
  }
  const credits = textCredits(body.documentText + body.messages.map((m) => m.content).join(""), settings.ai.credits.text);
  const stream = await withAiCredits(user, settings, credits, undefined, () => streamPdfChat(settings, body.documentName, body.documentText, body.messages));
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
});
