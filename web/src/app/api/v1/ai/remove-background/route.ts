import { removeBackground } from "@/lib/server/ai/images";
import { requireUser } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { consumeAiQuota } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { readUpload } from "@/lib/server/upload";

export const maxDuration = 120;

export const POST = route(async (req) => {
  const user = await requireUser(req);
  const settings = await requireFeature("remoteBackgroundRemoval", "background");
  const { file } = await readUpload(req, "image", 12, /^image\/(jpeg|png|webp)$|\.(jpe?g|png|webp)$/);
  await consumeAiQuota(user, settings);
  const png = await removeBackground(settings, file);
  return new Response(png, { headers: { "Content-Type": "image/png" } });
});
