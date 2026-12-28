"use client";
import { Plus, Trash, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils/cn";
import { parseStoredProfile, PROFILE_FIELDS, PROFILE_STORAGE_KEY, type StoredProfile } from "./logic";

/** Reads/writes the "My details" profile in localStorage (this browser only). */
export function useMyDetails() {
  const [profile, setProfile] = useState<StoredProfile>({ values: {}, extras: [] });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage after mount
    setProfile(parseStoredProfile(localStorage.getItem(PROFILE_STORAGE_KEY)));
    setLoaded(true);
  }, []);
  const save = (next: StoredProfile) => {
    setProfile(next);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      toast.error("Couldn't save your details in this browser.");
    }
  };
  const clear = () => {
    localStorage.removeItem(PROFILE_STORAGE_KEY);
    setProfile({ values: {}, extras: [] });
  };
  return { profile, save, clear, loaded };
}

export function MyDetailsEditor({ profile, onChange, onClear }: { profile: StoredProfile; onChange: (p: StoredProfile) => void; onClear: () => void }) {
  const filled = Object.values(profile.values).filter((v) => v.trim()).length + profile.extras.filter((e) => e.value.trim()).length;
  const setValue = (key: string, value: string) => onChange({ ...profile, values: { ...profile.values, [key]: value } });
  const setExtra = (i: number, patch: Partial<{ label: string; value: string }>) =>
    onChange({ ...profile, extras: profile.extras.map((e, j) => (j === i ? { ...e, ...patch } : e)) });

  return (
    <details className="card group p-0" data-testid="form-mydetails">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-5 [&::-webkit-details-marker]:hidden">
        <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-accent/10 text-accent">
          <UserRound className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">My details</span>
          <span className="block text-sm text-ink-2">{filled ? `${filled} saved · used to fill forms` : "Save your details once, fill forms in a tap"}</span>
        </span>
        <span className="text-sm font-semibold text-accent group-open:hidden">Edit</span>
        <span className="hidden text-sm font-semibold text-accent group-open:inline">Close</span>
      </summary>
      <div className="space-y-4 border-t border-line p-5">
        <p className="text-sm text-ink-2">Stays in this browser only (never on our servers). It&apos;s sent only when you press “Auto-fill with AI”, just for that request.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {PROFILE_FIELDS.map((f) => (
            <div key={f.key} className={cn("space-y-1.5", f.wide && "sm:col-span-2")}>
              <label htmlFor={`md-${f.key}`} className="block text-sm font-medium text-ink">
                {f.label}
              </label>
              <Input
                id={`md-${f.key}`}
                type={f.type ?? "text"}
                autoComplete={f.autoComplete ?? "off"}
                value={profile.values[f.key] ?? ""}
                onChange={(e) => setValue(f.key, e.target.value)}
                maxLength={500}
                dir="auto"
              />
            </div>
          ))}
        </div>
        {profile.extras.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">More details</p>
            {profile.extras.map((e, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input aria-label="Detail name" placeholder="e.g. Visa number" value={e.label} onChange={(ev) => setExtra(i, { label: ev.target.value })} maxLength={60} className="w-2/5" dir="auto" />
                <Input aria-label={`${e.label || "Detail"} value`} placeholder="Value" value={e.value} onChange={(ev) => setExtra(i, { value: ev.target.value })} maxLength={500} dir="auto" />
                <button
                  type="button"
                  aria-label={`Remove ${e.label || "detail"}`}
                  onClick={() => onChange({ ...profile, extras: profile.extras.filter((_, j) => j !== i) })}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2 hover:text-danger"
                >
                  <Trash className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => onChange({ ...profile, extras: [...profile.extras, { label: "", value: "" }] })} disabled={profile.extras.length >= 40}>
            <Plus className="h-4 w-4" /> Add a detail
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              onClear();
              toast.success("Your details were removed from this browser.");
            }}
            disabled={!filled && !profile.extras.length}
          >
            Clear my details
          </Button>
        </div>
      </div>
    </details>
  );
}
