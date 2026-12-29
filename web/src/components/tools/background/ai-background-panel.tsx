"use client";
import { WandSparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { AiBadge } from "@/components/site/ai-badge";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { haptic } from "@/lib/client/haptics";
import { aiErrorToast } from "./ai-errors";
import { base64ToBlob, decodeImage, type Bitmap } from "./canvas";
import { Chip } from "./controls";
import type { AiSize } from "./geometry";

export type AiStyle = "studio" | "nature" | "luxury" | "minimal" | "festive";

const STYLES: { id: AiStyle; label: string }[] = [
  { id: "studio", label: "Studio" },
  { id: "nature", label: "Nature" },
  { id: "luxury", label: "Luxury" },
  { id: "minimal", label: "Minimal" },
  { id: "festive", label: "Festive" },
];

const IDEAS = ["Marble table, soft morning light", "Sandy beach at golden hour", "Wooden desk with green plants", "Pastel podium, studio lighting"];

export interface AiImage {
  bitmap: Bitmap;
  url: string;
}

/** Prompt + style → POST /api/v1/ai/generate-background. The cut-out is composited on top by the caller. */
export function AiBackgroundPanel({
  size,
  current,
  onImage,
  centre,
  onCentre,
}: {
  size: AiSize;
  current: AiImage | null;
  onImage: (img: AiImage) => void;
  centre: boolean;
  onCentre: (v: boolean) => void;
}) {
  const { getToken } = useAuth();
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState<AiStyle>("studio");
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    setBusy(true);
    try {
      const res = await api<{ image: string; mediaType?: string }>("/api/v1/ai/generate-background", {
        body: { prompt: prompt.trim().slice(0, 500), style, size },
        token: getToken,
      });
      if (!res?.image) throw new Error("The AI didn't send back an image. Please try again.");
      const blob = base64ToBlob(res.image, res.mediaType || "image/png");
      const bitmap = await decodeImage(blob);
      onImage({ bitmap, url: URL.createObjectURL(blob) });
      haptic("success");
      toast.success("New background ready 🎨", { description: "Your photo is placed on top. Generate again for another take." });
    } catch (e) {
      haptic("error");
      aiErrorToast(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="bg-ai-panel">
      <Field label="Describe the scene" htmlFor="bg-ai-prompt" hint="Optional — or just pick a style. Only this text is sent, not your photo.">
        <Input
          id="bg-ai-prompt"
          data-testid="bg-ai-prompt"
          value={prompt}
          maxLength={500}
          placeholder="e.g. marble table, soft morning light"
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !busy && generate()}
        />
      </Field>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1">
        {IDEAS.map((idea) => (
          <button
            key={idea}
            type="button"
            onClick={() => setPrompt(idea)}
            className="shrink-0 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink"
          >
            {idea}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Style" className="flex flex-wrap gap-2">
        {STYLES.map((s) => (
          <Chip key={s.id} active={style === s.id} onClick={() => setStyle(s.id)} testId={`bg-ai-style-${s.id}`}>
            {s.label}
          </Chip>
        ))}
      </div>
      <Switch checked={centre} onChange={onCentre} label="Centre the subject with a soft shadow" description="Great for product photos on a generated scene." />
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={generate} disabled={busy} data-testid="bg-ai-generate">
          {busy ? <LensLoader size={22} label="Generating" /> : <WandSparkles className="h-5 w-5" />}
          {busy ? "Generating…" : current ? "Generate another" : "Generate background"}
          {!busy && <AiBadge credits={1} />}
        </Button>
        {current && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.url} alt="Generated background" className="h-14 w-14 rounded-[14px] border border-line object-cover" />
        )}
      </div>
    </div>
  );
}
