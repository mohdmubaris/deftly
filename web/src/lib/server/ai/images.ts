import "server-only";
import type { Settings } from "@/lib/config-schema";
import { ApiError } from "../http";
import { getSecret } from "../integrations";

export async function removeBackground(settings: Settings, image: Blob): Promise<ArrayBuffer> {
  const provider = settings.ai.backgroundProvider;
  const key = await getSecret(provider);
  if (!key) throw new ApiError("provider_not_configured", "Background removal isn't set up yet. An admin needs to add a provider key.");
  const form = new FormData();
  form.set("image_file", image, (image as File).name || "image.png");
  let res: Response;
  try {
    if (provider === "removebg") {
      form.set("size", "auto");
      form.set("format", "png");
      res = await fetch("https://api.remove.bg/v1.0/removebg", { method: "POST", headers: { "X-Api-Key": key }, body: form, signal: AbortSignal.timeout(90_000) });
    } else {
      res = await fetch("https://sdk.photoroom.com/v1/segment", { method: "POST", headers: { "x-api-key": key }, body: form, signal: AbortSignal.timeout(90_000) });
    }
  } catch {
    throw new ApiError("provider_error", "The background removal service is unreachable right now.");
  }
  if (res.status === 401 || res.status === 403) throw new ApiError("provider_not_configured", "The background removal key was rejected.");
  if (res.status === 402) throw new ApiError("provider_error", "The background removal account is out of credits.");
  if (!res.ok) {
    console.error("[deftly] background removal failed", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new ApiError("provider_error", `Background removal failed (HTTP ${res.status}).`);
  }
  return res.arrayBuffer();
}

const STYLE_HINTS: Record<string, string> = {
  studio: "seamless professional photo studio backdrop, soft diffused key light, subtle floor shadow area",
  nature: "natural outdoor setting, soft daylight, shallow depth of field",
  luxury: "premium marble and brushed metal surfaces, warm elegant lighting",
  minimal: "clean minimal pastel backdrop with gentle gradient and soft shadows",
  festive: "tasteful festive setting with warm bokeh lights, celebratory but uncluttered",
};

export async function generateBackground(settings: Settings, prompt: string, style: string, size: string): Promise<string> {
  const key = await getSecret("openai");
  if (!key) throw new ApiError("provider_not_configured", "AI backgrounds aren't set up yet. An admin needs to add the OpenAI key.");
  const fullPrompt = `Empty product photography background, no products, no people, no text, no logos. Leave the centre clear for a product to be placed. ${STYLE_HINTS[style] ?? STYLE_HINTS.studio}. ${prompt}`.slice(0, 3800);
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: settings.ai.imageModel, prompt: fullPrompt, size, n: 1 }),
      signal: AbortSignal.timeout(170_000),
    });
  } catch {
    throw new ApiError("provider_error", "The image service is unreachable right now.");
  }
  if (res.status === 401 || res.status === 403) throw new ApiError("provider_not_configured", "The OpenAI key was rejected.");
  if (res.status === 400) throw new ApiError("invalid_request", "That prompt couldn't be used. Try describing the scene differently.");
  if (!res.ok) throw new ApiError("provider_error", `Image generation failed (HTTP ${res.status}).`);
  const j = (await res.json()) as { data?: { b64_json?: string }[] };
  const b64 = j.data?.[0]?.b64_json;
  if (!b64) throw new ApiError("provider_error", "The image service returned no image.");
  return b64;
}
