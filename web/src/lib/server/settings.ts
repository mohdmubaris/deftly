import "server-only";
import { DEFAULT_SETTINGS, FEATURE_KEYS, normalizeSettings, type FeatureKey, type PublicConfig, type Settings } from "@/lib/config-schema";
import type { ToolId } from "@/lib/tools";
import { ApiError } from "./http";
import { configuredProviders } from "./integrations";
import { getStore, tryGetStore } from "./store";

export async function getSettings(): Promise<Settings> {
  const store = tryGetStore();
  if (!store) return DEFAULT_SETTINGS;
  try {
    return normalizeSettings(await store.getSettings());
  } catch (e) {
    console.error("[snapdeft] settings read failed, using defaults", e);
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(s: Settings) {
  await getStore().saveSettings(s);
}

/** Which provider each feature needs. */
export function providerForFeature(feature: FeatureKey, s: Settings): string | null {
  switch (feature) {
    case "aiChat":
    case "aiOcr":
    case "aiFormFill":
    case "summaries":
    case "aiBoards":
      return "anthropic";
    case "transcription":
      return s.ai.transcriptionProvider;
    case "aiBackgrounds":
      return "openai";
    case "remoteBackgroundRemoval":
      return s.ai.backgroundProvider;
    case "priceCheck":
      return null; // Open Food Facts / UPCitemdb work without a key; SerpApi adds prices.
  }
}

export async function computeFeatures(s: Settings): Promise<Record<FeatureKey, boolean>> {
  const configured = await configuredProviders();
  return Object.fromEntries(
    FEATURE_KEYS.map((k) => {
      const provider = providerForFeature(k, s);
      return [k, s.features[k] && (provider === null || configured.has(provider))];
    }),
  ) as Record<FeatureKey, boolean>;
}

export async function getPublicConfig(): Promise<PublicConfig> {
  const s = await getSettings();
  return {
    tools: s.tools,
    features: await computeFeatures(s),
    banner: s.banner,
    links: s.links,
    pcComingSoon: s.pcComingSoon,
    maintenance: s.maintenance,
    limits: s.limits,
    minAppVersion: s.minAppVersion,
    plans: s.plans,
    promos: s.promos.filter((p) => p.enabled),
    content: s.content,
    boards: s.boards,
    credits: s.ai.credits,
  };
}

/** Guards an AI/tool endpoint: maintenance, tool switch and feature availability. */
export async function requireFeature(feature: FeatureKey, tool: ToolId): Promise<Settings> {
  const s = await getSettings();
  if (s.maintenance) throw new ApiError("maintenance", "Snapdeft is under maintenance. Please try again soon.");
  if (!s.tools[tool].enabled) throw new ApiError("tool_disabled", "This tool is turned off right now.");
  if (!s.features[feature]) throw new ApiError("tool_disabled", "This feature is turned off right now.");
  const provider = providerForFeature(feature, s);
  if (provider && !(await configuredProviders()).has(provider)) {
    throw new ApiError("provider_not_configured", "This feature isn't set up yet. An admin needs to add the provider key.");
  }
  return s;
}
