import "server-only";
import type { Settings } from "@/lib/config-schema";
import { adminRoleFor } from "../admins";
import type { AuthedUser } from "../auth";
import { ApiError } from "../http";
import { getSecret } from "../integrations";
import { planFor } from "../quota";

/**
 * ✦ AI background removal (Plus). The photo is streamed to the configured provider and the result is
 * streamed straight back — nothing is written to disk or kept on our side.
 */

export type AiShadow = "none" | "soft" | "hard" | "floating";

export interface AiRemoveOptions {
  shadow: AiShadow;
  relight: boolean;
}

export const providerCapabilities = (provider: Settings["ai"]["backgroundProvider"]) => ({
  provider,
  shadows: provider === "photoroom",
  relight: provider === "photoroom",
});

const PLAN_RANK = { free: 0, plus: 1, pro: 2 } as const;

/** Running AI on several photos at once is a Pro perk (admins are always allowed). */
export async function assertBulkAllowed(user: AuthedUser, settings: Settings, batch: number): Promise<void> {
  if (batch <= 1) return;
  if (await adminRoleFor(user).catch(() => null)) return;
  const plan = await planFor(user.uid);
  if (PLAN_RANK[plan] < PLAN_RANK.pro) {
    throw new ApiError("forbidden", `AI on many photos at once is part of Snapdeft ${settings.plans.pro.name}. Do them one by one, or use the free on-device remover for the whole batch.`);
  }
}

/** Photoroom v2 shadow mode for our options (new AI Shadows model). */
const SHADOW_PRESET: Record<Exclude<AiShadow, "none">, { mode: string; overrides: Record<string, string> }> = {
  soft: { mode: "ai.preset-soft", overrides: {} },
  hard: { mode: "ai.preset-hard", overrides: {} },
  floating: { mode: "ai.auto-with-overrides", overrides: { "shadow.spreadOverride": "short", "shadow.subjectPoseOverride": "upright" } },
};

function providerFailure(res: Response, what: string): ApiError {
  if (res.status === 401 || res.status === 403) return new ApiError("provider_not_configured", `The ${what} key was rejected.`);
  if (res.status === 402) {
    console.error(`[snapdeft] ${what} account is out of credits`);
    return new ApiError("provider_error", "Background removal isn't available right now. Use the free on-device option instead.");
  }
  if (res.status === 429) return new ApiError("provider_error", "Background removal is busy. Please try again in a minute.");
  return new ApiError("provider_error", "Background removal failed. Please try again.");
}

/** Returns a streaming Response with the cut-out (transparent PNG). */
export async function removeBackgroundAi(settings: Settings, image: File, opts: AiRemoveOptions): Promise<Response> {
  const provider = settings.ai.backgroundProvider;
  const extras = opts.shadow !== "none" || opts.relight;
  if (extras && !providerCapabilities(provider).shadows) {
    throw new ApiError("invalid_request", "AI shadows and relighting aren't available right now. Use the free on-device shadow instead.");
  }
  const key = await getSecret(provider);
  if (!key) throw new ApiError("provider_not_configured", "Background removal isn't set up yet. An admin needs to add a provider key.");
  const name = image.name || "image.jpg";

  let res: Response;
  try {
    if (provider === "removebg") {
      const form = new FormData();
      form.set("image_file", image, name);
      form.set("size", "auto");
      form.set("format", "png");
      res = await fetch("https://api.remove.bg/v1.0/removebg", { method: "POST", headers: { "X-Api-Key": key }, body: form, signal: AbortSignal.timeout(90_000) });
    } else if (!extras) {
      const form = new FormData();
      form.set("image_file", image, name);
      form.set("format", "png");
      form.set("size", "full");
      form.set("despill", "true");
      res = await fetch("https://sdk.photoroom.com/v1/segment", { method: "POST", headers: { "x-api-key": key }, body: form, signal: AbortSignal.timeout(90_000) });
    } else {
      // Image Editing API (Photoroom Plus plan): https://docs.photoroom.com — POST /v2/edit
      const form = new FormData();
      form.set("imageFile", image, name);
      form.set("removeBackground", "true");
      form.set("outputSize", "originalImage");
      form.set("export.format", "png");
      const headers: Record<string, string> = { "x-api-key": key, "pr-hd-background-removal": "auto" };
      if (opts.shadow !== "none") {
        const preset = SHADOW_PRESET[opts.shadow];
        headers["pr-ai-shadows-model-version"] = "2026-04-15";
        form.set("shadow.mode", preset.mode);
        for (const [k, v] of Object.entries(preset.overrides)) form.set(k, v);
      }
      if (opts.relight) form.set("lighting.mode", "ai.auto");
      res = await fetch("https://image-api.photoroom.com/v2/edit", { method: "POST", headers, body: form, signal: AbortSignal.timeout(120_000) });
    }
  } catch {
    throw new ApiError("provider_error", "The background removal service is unreachable right now.");
  }
  if (!res.ok || !res.body) {
    console.error("[snapdeft] background removal failed", provider, res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw providerFailure(res, provider === "removebg" ? "remove.bg" : "Photoroom");
  }
  const type = res.headers.get("content-type") ?? "image/png";
  return new Response(res.body, { headers: { "Content-Type": type.startsWith("image/") ? type : "image/png", "Cache-Control": "no-store" } });
}
