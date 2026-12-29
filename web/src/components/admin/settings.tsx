"use client";
import { Save, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { Switch } from "@/components/ui/switch";
import { ToolIcon } from "@/components/site/tool-icon";
import type { FeatureKey, Settings } from "@/lib/config-schema";
import { TOOLS } from "@/lib/tools";
import { ContentPanel, PlansPanel, PromosPanel } from "./plans-promos";
import { CLAUDE_MODELS } from "@/lib/ai-pricing";
import { CreditsPanel } from "./credits";
import { ErrorNote, notifyError, Panel, useAdminApi, useAdminResource } from "./shared";

const FEATURES: { key: FeatureKey; label: string; needs: string }[] = [
  { key: "aiChat", label: "Chat with PDF", needs: "Anthropic" },
  { key: "aiOcr", label: "Enhanced AI text recognition (Arabic/English)", needs: "Anthropic" },
  { key: "aiFormFill", label: "Auto-fill PDF forms", needs: "Anthropic" },
  { key: "transcription", label: "Transcription with speaker labels", needs: "the transcription provider below" },
  { key: "summaries", label: "Summaries & action items", needs: "Anthropic" },
  { key: "aiBackgrounds", label: "AI-generated backgrounds", needs: "OpenAI" },
  { key: "remoteBackgroundRemoval", label: "Cloud background removal (website)", needs: "Photoroom" },
  { key: "aiBoards", label: "AI for boards", needs: "Anthropic" },
  { key: "priceCheck", label: "Barcode price check", needs: "free sources (+ SerpApi for store prices)" },
];

type View = "tools" | "site";
interface ConfigResponse {
  settings: Settings;
  effectiveFeatures: Record<FeatureKey, boolean>;
  /** Credits free users spent today, all together. */
  freePoolUsed?: number;
}

const nullable = (v: string) => (v.trim() ? v.trim() : null);

export function SettingsEditor({ view, owner }: { view: View; owner: boolean }) {
  const call = useAdminApi();
  const { data, error, setData } = useAdminResource<ConfigResponse>("/api/admin/config");
  const [draft, setDraft] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [base, setBase] = useState<Settings | null>(null);
  if (data && data.settings !== base) {
    // Start editing from freshly loaded/saved settings (derived state, set during render).
    setBase(data.settings);
    setDraft(structuredClone(data.settings));
  }

  if (error) return <ErrorNote error={error} />;
  if (!draft || !data) return <LensLoader className="mx-auto my-10" />;
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.settings);
  const set = (fn: (s: Settings) => void) =>
    setDraft((d) => {
      if (!d) return d;
      const c = structuredClone(d);
      fn(c);
      return c;
    });

  const save = async () => {
    setSaving(true);
    try {
      const r = await call<ConfigResponse & { ok: boolean }>("/api/admin/config", { method: "PUT", body: draft });
      setData({ settings: r.settings, effectiveFeatures: r.effectiveFeatures, freePoolUsed: r.freePoolUsed ?? data?.freePoolUsed });
      toast.success("Saved — apps and the website pick this up within a minute.");
    } catch (e) {
      notifyError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 pb-24">
      {view === "tools" ? (
        <>
          <Panel title="Tools" description="Hide a tool everywhere, or show a badge on it.">
            <ul className="divide-y divide-line">
              {TOOLS.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
                  <ToolIcon id={t.id} size="sm" />
                  <span className="min-w-[140px] flex-1 font-semibold text-ink">{t.name}</span>
                  <Select
                    aria-label={`${t.name} badge`}
                    value={draft.tools[t.id].badge ?? ""}
                    onChange={(e) => set((s) => void (s.tools[t.id].badge = (e.target.value || null) as Settings["tools"][typeof t.id]["badge"]))}
                    className="h-10 w-36"
                  >
                    <option value="">No badge</option>
                    <option value="new">New</option>
                    <option value="beta">Beta</option>
                    <option value="soon">Coming soon</option>
                  </Select>
                  <div className="w-28">
                    <Switch checked={draft.tools[t.id].enabled} onChange={(v) => set((s) => void (s.tools[t.id].enabled = v))} label={draft.tools[t.id].enabled ? "On" : "Off"} />
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="AI features" description="A feature only reaches users when it's switched on here AND its provider is connected in Integrations.">
            <ul className="divide-y divide-line">
              {FEATURES.map((f) => {
                const on = draft.features[f.key];
                const live = data.effectiveFeatures[f.key];
                return (
                  <li key={f.key} className="py-3">
                    <Switch checked={on} onChange={(v) => set((s) => void (s.features[f.key] = v))} label={f.label} description={`Needs ${f.needs}.`} />
                    {on && !live && !dirty && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-warning">
                        <TriangleAlert className="h-3.5 w-3.5" /> Hidden from users until its provider is connected.
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel title="AI models & providers">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Claude model" htmlFor="model" hint="Used for boards, chat, text scan, form fill and summaries.">
                <Select id="model" value={draft.ai.model} onChange={(e) => set((s) => void (s.ai.model = e.target.value))}>
                  {Object.entries(CLAUDE_MODELS).map(([id, m]) => (
                    <option key={id} value={id}>
                      {m.name}
                    </option>
                  ))}
                  {!(draft.ai.model in CLAUDE_MODELS) && <option value={draft.ai.model}>{draft.ai.model}</option>}
                </Select>
              </Field>
              <Field label="Effort" htmlFor="effort" hint="Higher = more thorough, slower and more expensive.">
                <Select id="effort" value={draft.ai.effort} onChange={(e) => set((s) => void (s.ai.effort = e.target.value as Settings["ai"]["effort"]))}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </Select>
              </Field>
              <Field label="Transcription provider" htmlFor="tp">
                <Select id="tp" value={draft.ai.transcriptionProvider} onChange={(e) => set((s) => void (s.ai.transcriptionProvider = e.target.value as Settings["ai"]["transcriptionProvider"]))}>
                  <option value="deepgram">Deepgram</option>
                  <option value="openai">OpenAI (Whisper)</option>
                  <option value="elevenlabs">ElevenLabs (Scribe)</option>
                </Select>
              </Field>
              <Field label="Transcription model" htmlFor="tm">
                <Input id="tm" value={draft.ai.transcriptionModel} onChange={(e) => set((s) => void (s.ai.transcriptionModel = e.target.value))} />
              </Field>
              <Field label="Background removal provider" htmlFor="bp">
                <Select id="bp" value={draft.ai.backgroundProvider} onChange={(e) => set((s) => void (s.ai.backgroundProvider = e.target.value as Settings["ai"]["backgroundProvider"]))}>
                  <option value="photoroom">Photoroom, about $0.02 a photo</option>
                  <option value="removebg">remove.bg, about $0.20 a photo (closing down)</option>
                </Select>
              </Field>
              <Field label="Image model (AI backgrounds)" htmlFor="im">
                <Input id="im" value={draft.ai.imageModel} onChange={(e) => set((s) => void (s.ai.imageModel = e.target.value))} />
              </Field>
              <Field label="Price check country" htmlFor="pc">
                <Select id="pc" value={draft.ai.priceCountry} onChange={(e) => set((s) => void (s.ai.priceCountry = e.target.value as Settings["ai"]["priceCountry"]))}>
                  {[
                    ["ae", "United Arab Emirates"],
                    ["sa", "Saudi Arabia"],
                    ["qa", "Qatar"],
                    ["kw", "Kuwait"],
                    ["om", "Oman"],
                    ["bh", "Bahrain"],
                    ["us", "United States"],
                    ["gb", "United Kingdom"],
                    ["in", "India"],
                  ].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Panel>
          {owner && <PlansPanel draft={draft} set={set} />}
          {owner && <CreditsPanel draft={draft} set={set} poolUsed={data.freePoolUsed} />}
          <Panel title="Limits">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Max upload (MB)" htmlFor="lim-up" hint="1–30 MB. Check your host's request limit.">
                <Input id="lim-up" type="number" min={1} max={30} value={draft.limits.maxUploadMb} onChange={(e) => set((s) => void (s.limits.maxUploadMb = Number(e.target.value)))} />
              </Field>
              <Field label="Max PDF text for chat (characters)" htmlFor="lim-pdf">
                <Input id="lim-pdf" type="number" min={10000} step={10000} value={draft.limits.maxPdfChars} onChange={(e) => set((s) => void (s.limits.maxPdfChars = Number(e.target.value)))} />
              </Field>
            </div>
          </Panel>
        </>
      ) : (
        <>
          <Panel title="Announcement banner" description="A slim bar at the top of the website.">
            <div className="grid gap-4">
              <Switch checked={draft.banner.enabled} onChange={(v) => set((s) => void (s.banner.enabled = v))} label="Show banner" />
              <Field label="Text" htmlFor="b-text">
                <Input id="b-text" maxLength={160} value={draft.banner.text} onChange={(e) => set((s) => void (s.banner.text = e.target.value))} placeholder="Snapdeft for iPhone is here!" />
              </Field>
              <Field label="Link (optional)" htmlFor="b-url">
                <Input id="b-url" type="url" value={draft.banner.url ?? ""} onChange={(e) => set((s) => void (s.banner.url = nullable(e.target.value)))} placeholder="https://…" />
              </Field>
            </div>
          </Panel>
          <ContentPanel draft={draft} set={set} />
          <PromosPanel draft={draft} set={set} />
          <Panel title="App store links" description="Leave empty to show “Coming soon” badges.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="App Store URL" htmlFor="l-ios">
                <Input id="l-ios" type="url" value={draft.links.appStore ?? ""} onChange={(e) => set((s) => void (s.links.appStore = nullable(e.target.value)))} placeholder="https://apps.apple.com/app/…" />
              </Field>
              <Field label="Google Play URL" htmlFor="l-play">
                <Input id="l-play" type="url" value={draft.links.playStore ?? ""} onChange={(e) => set((s) => void (s.links.playStore = nullable(e.target.value)))} placeholder="https://play.google.com/store/apps/details?id=com.snapdeft" />
              </Field>
            </div>
          </Panel>
          <Panel title="Site & apps">
            <div className="grid gap-4">
              <Switch checked={draft.pcComingSoon} onChange={(v) => set((s) => void (s.pcComingSoon = v))} label="Show “Windows & Mac app — launching soon” badge" />
              <Switch checked={draft.maintenance} onChange={(v) => set((s) => void (s.maintenance = v))} label="Maintenance mode" description="Pauses AI features everywhere and shows a notice. On-device tools keep working." />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Minimum iOS app version" htmlFor="v-ios" hint="Older apps are asked to update.">
                  <Input id="v-ios" value={draft.minAppVersion.ios} onChange={(e) => set((s) => void (s.minAppVersion.ios = e.target.value))} />
                </Field>
                <Field label="Minimum Android app version" htmlFor="v-and">
                  <Input id="v-and" value={draft.minAppVersion.android} onChange={(e) => set((s) => void (s.minAppVersion.android = e.target.value))} />
                </Field>
              </div>
            </div>
          </Panel>
        </>
      )}
      {dirty && (
        <div className="glass fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-xl animate-rise items-center justify-between gap-3 rounded-full px-4 py-2.5 sm:inset-x-auto sm:start-1/2 sm:w-[520px] sm:-translate-x-1/2 rtl:sm:translate-x-1/2">
          <span className="text-sm font-medium text-ink">You have unsaved changes</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setDraft(structuredClone(data.settings))}>
              Discard
            </Button>
            <Button size="sm" onClick={save} disabled={saving} data-testid="admin-save-settings">
              {saving ? <LensLoader size={18} /> : <Save className="h-4 w-4" />} Save
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
