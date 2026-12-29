"use client";
import { ArrowDown, ArrowUp, Plus, Trash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Emoji3D } from "@/components/site/emoji3d";
import { PROMO_TONES, type Settings } from "@/lib/config-schema";
import { EMOJI_NAMES, type EmojiName } from "@/lib/emoji";
import { Panel } from "./shared";

type SetFn = (fn: (s: Settings) => void) => void;
const lines = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8);

export function PlansPanel({ draft, set }: { draft: Settings; set: SetFn }) {
  const p = draft.plans;
  return (
    <Panel
      title="Plans & AI credits"
      description="Every on-device tool is free and unlimited. Only AI features spend credits (1 per action; transcription 1 per started 10 minutes). Admins are unlimited."
    >
      <div className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Free — AI credits per day" htmlFor="lim-ai" hint="0 pauses AI for free users.">
            <Input id="lim-ai" type="number" min={0} value={draft.limits.aiRequestsPerDay} onChange={(e) => set((s) => void (s.limits.aiRequestsPerDay = Number(e.target.value)))} />
          </Field>
          <Field label="Currency" htmlFor="pl-cur" hint="ISO code, e.g. USD or AED.">
            <Input id="pl-cur" maxLength={3} value={p.currency} onChange={(e) => set((s) => void (s.plans.currency = e.target.value.toUpperCase()))} />
          </Field>
          <div className="pt-6">
            <Switch
              checked={p.purchasesEnabled}
              onChange={(v) => set((s) => void (s.plans.purchasesEnabled = v))}
              label="Sell plans"
              description="Turn on once Payments is set up or the store products exist. Until then upgrade buttons say “Coming soon”."
            />
          </div>
        </div>
        <Field label="Free plan — perks (one per line)" htmlFor="pl-free">
          <textarea id="pl-free" rows={4} className="w-full rounded-[14px] border border-line bg-surface p-3 text-sm text-ink" value={p.freePerks.join("\n")} onChange={(e) => set((s) => void (s.plans.freePerks = lines(e.target.value)))} />
        </Field>
        {(["plus", "pro"] as const).map((id) => (
          <fieldset key={id} className="grid gap-4 rounded-[18px] border border-line p-4">
            <legend className="px-1 text-sm font-medium text-ink">{p[id].name}</legend>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Name" htmlFor={`pl-${id}-n`}>
                <Input id={`pl-${id}-n`} value={p[id].name} onChange={(e) => set((s) => void (s.plans[id].name = e.target.value))} />
              </Field>
              <Field label="Monthly price" htmlFor={`pl-${id}-m`}>
                <Input id={`pl-${id}-m`} type="number" step="0.01" min={0} value={p[id].monthly} onChange={(e) => set((s) => void (s.plans[id].monthly = Number(e.target.value)))} />
              </Field>
              <Field label="Yearly price" htmlFor={`pl-${id}-y`}>
                <Input id={`pl-${id}-y`} type="number" step="0.01" min={0} value={p[id].yearly} onChange={(e) => set((s) => void (s.plans[id].yearly = Number(e.target.value)))} />
              </Field>
              <Field label="AI credits / month" htmlFor={`pl-${id}-c`}>
                <Input id={`pl-${id}-c`} type="number" min={1} value={p[id].creditsPerMonth} onChange={(e) => set((s) => void (s.plans[id].creditsPerMonth = Number(e.target.value)))} />
              </Field>
            </div>
            <Field label="Tagline" htmlFor={`pl-${id}-t`}>
              <Input id={`pl-${id}-t`} value={p[id].tagline} onChange={(e) => set((s) => void (s.plans[id].tagline = e.target.value))} />
            </Field>
            <Field label="Perks (one per line)" htmlFor={`pl-${id}-p`}>
              <textarea id={`pl-${id}-p`} rows={4} className="w-full rounded-[14px] border border-line bg-surface p-3 text-sm text-ink" value={p[id].perks.join("\n")} onChange={(e) => set((s) => void (s.plans[id].perks = lines(e.target.value)))} />
            </Field>
          </fieldset>
        ))}
        <p className="text-sm text-ink-2">
          Store prices are set in App Store Connect and Google Play Console (product IDs <code>snapdeft.plus.monthly</code>, <code>snapdeft.plus.yearly</code>, <code>snapdeft.pro.monthly</code>, <code>snapdeft.pro.yearly</code>) — keep these numbers in sync. Give someone a plan from <strong>Users</strong>.
        </p>
      </div>
    </Panel>
  );
}

export function PromosPanel({ draft, set }: { draft: Settings; set: SetFn }) {
  const promos = draft.promos;
  const move = (i: number, d: -1 | 1) =>
    set((s) => {
      const j = i + d;
      if (j < 0 || j >= s.promos.length) return;
      [s.promos[i], s.promos[j]] = [s.promos[j], s.promos[i]];
    });
  return (
    <Panel title="Promo banners" description="The swipeable cards on the home page and in the apps. Up to 8.">
      <div className="grid gap-4" data-testid="admin-promos">
        {promos.map((p, i) => (
          <div key={i} className="grid gap-3 rounded-[18px] border border-line p-4">
            <div className="flex items-center gap-3">
              <Emoji3D name={p.emoji} size={40} />
              <Switch checked={p.enabled} onChange={(v) => set((s) => void (s.promos[i].enabled = v))} label={p.title || "Untitled banner"} />
              <div className="ms-auto flex gap-1">
                <Button size="sm" variant="ghost" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === promos.length - 1}>
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" className="text-danger" aria-label="Delete banner" onClick={() => set((s) => void s.promos.splice(i, 1))}>
                  <Trash className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title" htmlFor={`pr-${i}-t`}>
                <Input id={`pr-${i}-t`} maxLength={60} value={p.title} onChange={(e) => set((s) => void (s.promos[i].title = e.target.value))} />
              </Field>
              <Field label="Subtitle" htmlFor={`pr-${i}-s`}>
                <Input id={`pr-${i}-s`} maxLength={100} value={p.subtitle} onChange={(e) => set((s) => void (s.promos[i].subtitle = e.target.value))} />
              </Field>
              <Field label="Button text" htmlFor={`pr-${i}-c`}>
                <Input id={`pr-${i}-c`} maxLength={30} value={p.cta} onChange={(e) => set((s) => void (s.promos[i].cta = e.target.value))} />
              </Field>
              <Field label="Link" htmlFor={`pr-${i}-h`} hint="/pricing, /tools/compressor, https://… or snapdeft://">
                <Input id={`pr-${i}-h`} value={p.href} onChange={(e) => set((s) => void (s.promos[i].href = e.target.value))} />
              </Field>
              <Field label="3D emoji" htmlFor={`pr-${i}-e`}>
                <Select id={`pr-${i}-e`} value={p.emoji} onChange={(e) => set((s) => void (s.promos[i].emoji = e.target.value as EmojiName))}>
                  {EMOJI_NAMES.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Colour" htmlFor={`pr-${i}-c2`}>
                <Select id={`pr-${i}-c2`} value={p.tone} onChange={(e) => set((s) => void (s.promos[i].tone = e.target.value as (typeof PROMO_TONES)[number]))}>
                  {PROMO_TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </div>
        ))}
        {promos.length < 8 && (
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() =>
              set((s) =>
                void s.promos.push({ id: `promo-${Date.now().toString(36)}`, enabled: false, title: "New banner", subtitle: "", cta: "Open", href: "/tools", emoji: "sparkles", tone: "red" }),
              )
            }
          >
            <Plus className="h-4 w-4" /> Add banner
          </Button>
        )}
      </div>
    </Panel>
  );
}

export function ContentPanel({ draft, set }: { draft: Settings; set: SetFn }) {
  const c = draft.content;
  const text = (key: Exclude<keyof Settings["content"], "faq">, label: string, max: number, hint?: string) => (
    <Field label={label} htmlFor={`ct-${key}`} hint={hint}>
      <Input id={`ct-${key}`} maxLength={max} value={c[key]} onChange={(e) => set((s) => void (s.content[key] = e.target.value))} />
    </Field>
  );
  return (
    <Panel title="Content" description="The words on the home page and the app's Home screen. Changes go live within a minute.">
      <div className="grid gap-4" data-testid="admin-content">
        <div className="grid gap-4 sm:grid-cols-2">
          {text("heroEyebrow", "Small label above the headline", 60)}
          {text("appGreeting", "App greeting", 40, "{name} becomes the person's first name.")}
          {text("heroTitle", "Headline", 60)}
          {text("heroHighlight", "Headline — red gradient part", 40)}
        </div>
        <Field label="Intro text" htmlFor="ct-sub">
          <textarea id="ct-sub" rows={3} maxLength={280} className="w-full rounded-[14px] border border-line bg-surface p-3 text-sm text-ink" value={c.heroSubtitle} onChange={(e) => set((s) => void (s.content.heroSubtitle = e.target.value))} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("heroSubtitleShort", "Intro text on phones", 90, "Keep it to one short line. Empty uses the full text.")}
          {text("ctaPrimary", "Main button", 30)}
          {text("ctaSecondary", "Second button (empty hides it)", 30)}
        </div>
        <p className="text-sm font-medium text-ink">Questions & answers</p>
        {c.faq.map((f, i) => (
          <div key={i} className="grid gap-2 rounded-[18px] border border-line p-3">
            <div className="flex gap-2">
              <Input aria-label={`Question ${i + 1}`} maxLength={120} value={f.q} onChange={(e) => set((s) => void (s.content.faq[i].q = e.target.value))} />
              <Button size="sm" variant="ghost" className="text-danger" aria-label={`Delete question ${i + 1}`} onClick={() => set((s) => void s.content.faq.splice(i, 1))}>
                <Trash className="h-4 w-4" />
              </Button>
            </div>
            <textarea aria-label={`Answer ${i + 1}`} rows={3} maxLength={600} className="w-full rounded-[14px] border border-line bg-surface p-3 text-sm text-ink" value={f.a} onChange={(e) => set((s) => void (s.content.faq[i].a = e.target.value))} />
          </div>
        ))}
        {c.faq.length < 12 && (
          <Button variant="secondary" className="w-fit" onClick={() => set((s) => void s.content.faq.push({ q: "New question", a: "Answer" }))}>
            <Plus className="h-4 w-4" /> Add question
          </Button>
        )}
      </div>
    </Panel>
  );
}
