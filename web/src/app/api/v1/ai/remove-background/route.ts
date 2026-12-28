import { assertBulkAllowed, providerCapabilities, removeBackgroundAi, type AiShadow } from "@/lib/server/ai/background";
import { requireUser } from "@/lib/server/auth";
import { ApiError, route } from "@/lib/server/http";
import { consumeAiQuota } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { readUpload } from "@/lib/server/upload";

export const maxDuration = 120;

const SHADOWS: AiShadow[] = ["none", "soft", "hard", "floating"];

/** What the configured provider can do (no photo involved). */
export const GET = route(async () => {
  const settings = await requireFeature("remoteBackgroundRemoval", "background");
  return Response.json(providerCapabilities(settings.ai.backgroundProvider));
});

/**
 * ✦ AI cut-out (Plus). Form fields: image (file), shadow (none|soft|hard|floating), relight ("1"),
 * batch (photos in this run; more than one needs Pro). 1 credit, +1 for AI shadows / relighting.
 * The photo is streamed to the provider and the result streamed back; nothing is stored.
 */
export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  const settings = await requireFeature("remoteBackgroundRemoval", "background");
  const { file, form } = await readUpload(req, "image", 12, /^image\/(jpeg|png|webp)$|\.(jpe?g|png|webp)$/);
  const shadow = String(form.get("shadow") ?? "none") as AiShadow;
  if (!SHADOWS.includes(shadow)) throw new ApiError("invalid_request", "Unknown shadow style.");
  const relight = form.get("relight") === "1";
  const batch = Math.max(1, Math.min(100, Number.parseInt(String(form.get("batch") ?? "1"), 10) || 1));
  const extras = shadow !== "none" || relight;
  if (extras && !providerCapabilities(settings.ai.backgroundProvider).shadows) {
    throw new ApiError("invalid_request", "AI shadows and relighting need the Photoroom provider. Use the free on-device shadow instead.");
  }

  await assertBulkAllowed(user, settings, batch);
  // Plan gates (Plus by default) are checked inside consumeAiQuota before anything is charged.
  if (extras) await consumeAiQuota(user, settings, 1, "background.ai-shadow");
  await consumeAiQuota(user, settings, 1, "background.ai");
  return removeBackgroundAi(settings, file, { shadow, relight });
});
