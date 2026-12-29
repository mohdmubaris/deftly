"use client";
import { Bell, Download, HardDrive, Play, Share2, ShieldCheck, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { haptic } from "@/lib/client/haptics";
import { exportBackup, getNotesSettings, importBackup, saveNotesSettings } from "@/lib/client/notes-db";
import { cn } from "@/lib/utils/cn";
import { InstallHint } from "./install-hint";
import { DEFAULT_NOTES_SETTINGS, parseBackup, type MergeStrategy, type NotesSettings } from "./notes-model";
import { notifyState, requestNotify, triggersSupported, type NotifyState } from "./notify";
import { formatHm, nextDailyOccurrence } from "./reminder-math";
import { playTone, TONES } from "./tones";
import { whenLabel } from "./todo-format";

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function NotesSettingsPanel() {
  const [s, setS] = useState<NotesSettings>(DEFAULT_NOTES_SETTINGS);
  const [perm, setPerm] = useState<NotifyState>("unsupported");
  const [strategy, setStrategy] = useState<MergeStrategy>("merge");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read device-only preferences after mount
    setS(getNotesSettings());
    setPerm(notifyState());
  }, []);

  const update = (p: Partial<NotesSettings>) => {
    const next = { ...s, ...p };
    setS(next);
    saveNotesSettings(next);
  };
  const updateDaily = (p: Partial<NotesSettings["daily"]>) => update({ daily: { ...s.daily, ...p } });

  const next = s.daily.enabled ? nextDailyOccurrence(s.daily, new Date()) : null;

  const doExport = async (share: boolean) => {
    try {
      const b = await exportBackup();
      const name = `snapdeft-notes-${b.exportedAt.slice(0, 10)}.json`;
      const f = new File([JSON.stringify(b, null, 2)], name, { type: "application/json" });
      if (share && navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], title: "Snapdeft Notes backup" });
      } else {
        const url = URL.createObjectURL(f);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      haptic("success");
      toast.success("Backup ready", { description: `${b.notes.length} notes and ${b.todos.length} to-dos. Keep it in iCloud Drive, Google Drive or any drive app.` });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      toast.error("Couldn't make a backup");
    }
  };

  const doImport = async (f: File) => {
    if (f.size > 50_000_000) return toast.error("That file is too big to be a notes backup.");
    const r = parseBackup(await f.text());
    if (!r.ok) {
      haptic("error");
      return toast.error(r.error);
    }
    if (strategy === "replace" && !confirm("Replace everything on this device with this backup? Notes and to-dos that aren't in the backup will be deleted.")) return;
    try {
      const res = await importBackup(r.backup, strategy, { settings: strategy === "replace" });
      haptic("success");
      setS(getNotesSettings());
      toast.success("Restored", { description: `${res.notes} notes, ${res.todos} to-dos and ${res.lists} lists brought in.` });
    } catch {
      toast.error("Couldn't restore this backup");
    }
  };

  return (
    <div className="space-y-5">
      <Card className="space-y-5">
        <div className="flex items-start gap-3">
          <Bell className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div>
            <h3 className="font-semibold text-ink">Everyday reminder</h3>
            <p className="text-sm text-ink-2">A gentle nudge with today&apos;s to-dos.</p>
          </div>
        </div>
        <Switch checked={s.daily.enabled} onChange={(v) => updateDaily({ enabled: v })} label="Remind me every day" description={next ? `Next: ${whenLabel(next.toISOString(), false, new Date())}` : "Off"} />
        <div className={cn("space-y-4", !s.daily.enabled && "pointer-events-none opacity-50")}>
          <label className="flex items-center justify-between gap-4">
            <span className="text-[15px] font-medium text-ink">Time</span>
            <input type="time" value={s.daily.time} onChange={(e) => e.target.value && updateDaily({ time: e.target.value })} className="h-11 rounded-[14px] border border-line bg-surface px-3 text-ink outline-none focus:border-accent" aria-label="Reminder time" />
          </label>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[15px] font-medium text-ink">Days</span>
            <div className="flex gap-1">
              {DAYS.map((d, i) => {
                const on = s.daily.days.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    aria-label={DAY_NAMES[i]}
                    onClick={() => {
                      haptic("tick");
                      updateDaily({ days: on ? s.daily.days.filter((x) => x !== i) : [...s.daily.days, i].sort() });
                    }}
                    className={cn("grid h-9 w-9 place-items-center rounded-full text-sm font-semibold", on ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-2")}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </div>
          {s.daily.days.length === 0 && <p className="text-xs text-ink-3">No days picked means every day.</p>}
          <p className="text-xs text-ink-3">At {formatHm(s.daily.time)}</p>
        </div>
      </Card>

      <Card className="space-y-4">
        <h3 className="font-semibold text-ink">Notification tone</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TONES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={s.tone === t.id}
              onClick={() => {
                haptic("tick");
                update({ tone: t.id });
                playTone(t.id, s.volume);
              }}
              className={cn("flex items-center gap-2 rounded-[14px] border px-3 py-3 text-start text-sm font-semibold transition-colors", s.tone === t.id ? "border-accent bg-accent/10 text-ink" : "border-line bg-surface text-ink-2 hover:text-ink")}
            >
              {t.name}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3">
          <span className="w-16 text-[15px] font-medium text-ink">Volume</span>
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => update({ volume: Number(e.target.value) })} className="flex-1 accent-[var(--accent)]" aria-label="Volume" />
          <Button size="sm" variant="secondary" onClick={() => playTone(s.tone, s.volume)}>
            <Play className="h-4 w-4" /> Preview
          </Button>
        </label>
        <Switch checked={s.vibrate} onChange={(v) => update({ vibrate: v })} label="Vibrate" description="On phones that support it." />
      </Card>

      <Card className="space-y-4">
        <h3 className="font-semibold text-ink">Notifications</h3>
        {perm === "unsupported" ? (
          <p className="text-sm text-ink-2">This browser can&apos;t show notifications. Reminders still play your tone while Snapdeft is open.</p>
        ) : (
          <>
            <Switch
              checked={s.notify && perm === "granted"}
              onChange={async (v) => {
                if (v && perm !== "granted") {
                  const p = await requestNotify();
                  setPerm(p);
                  if (p !== "granted") {
                    toast("Notifications are blocked", { description: "Allow them for this site in your browser settings, then try again." });
                    return;
                  }
                }
                update({ notify: v });
              }}
              label="Show system notifications"
              description={perm === "denied" ? "Blocked in your browser settings." : "So reminders show even when you're in another tab."}
            />
          </>
        )}
        <div className="rounded-[14px] bg-surface-2 p-4 text-sm leading-relaxed text-ink-2">
          <p className="font-semibold text-ink">How reminders work on the web</p>
          <p className="mt-1">
            Websites can only remind you while Snapdeft is open in a tab or installed as an app. If a reminder was missed while it was closed, you&apos;ll see it next time you open Snapdeft.
            {triggersSupported() ? " Your browser can also schedule some reminders while closed." : ""}
          </p>
          <p className="mt-2">The Snapdeft app on iPhone and Android delivers reminders even when it&apos;s closed.</p>
        </div>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-start gap-3">
          <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-ink-2" />
          <div>
            <h3 className="font-semibold text-ink">Backup &amp; restore</h3>
            <p className="text-sm text-ink-2">Your notes live only in this browser. Save a backup file and keep it in iCloud Drive, Google Drive or any drive app — clearing browser data deletes everything here.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void doExport(false)}>
            <Download className="h-4 w-4" /> Download backup
          </Button>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <Button variant="secondary" onClick={() => void doExport(true)}>
              <Share2 className="h-4 w-4" /> Share to a drive
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <Button variant="secondary" onClick={() => file.current?.click()}>
            <Upload className="h-4 w-4" /> Restore from file
          </Button>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="radio" name="strategy" checked={strategy === "merge"} onChange={() => setStrategy("merge")} className="accent-[var(--accent)]" /> Merge (keep newest)
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-2">
            <input type="radio" name="strategy" checked={strategy === "replace"} onChange={() => setStrategy("replace")} className="accent-[var(--accent)]" /> Replace everything
          </label>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void doImport(f);
            }}
          />
        </div>
      </Card>

      <InstallHint />

      <div className="flex items-start gap-3 px-1 text-sm text-ink-2">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
        <p>Notes and to-dos never leave your device. Voice → to-do sends only your recording or text to the AI, securely, and nothing is stored by us afterwards.</p>
      </div>
    </div>
  );
}
