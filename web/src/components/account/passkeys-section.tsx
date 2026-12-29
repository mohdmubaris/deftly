"use client";
import { Fingerprint, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/client/auth";
import { addPasskey, listPasskeys, passkeysSupported, removePasskey, type PasskeyInfo } from "@/lib/client/passkeys";

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Never");

/** Account → Passkeys: add a passkey for this device, see and remove existing ones. */
export function PasskeysSection() {
  const { getToken } = useAuth();
  const [keys, setKeys] = useState<PasskeyInfo[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);

  const load = useCallback(async () => {
    try {
      setKeys((await listPasskeys(getToken)).passkeys);
    } catch {
      setKeys([]);
    }
  }, [getToken]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection after hydration
    setSupported(passkeysSupported());
    void load();
  }, [load]);

  const add = async () => {
    setBusy("add");
    try {
      if (await addPasskey(getToken)) {
        toast.success("Passkey added", { description: "Next time, sign in with Face ID, fingerprint or your device PIN." });
        await load();
      }
    } catch (e) {
      toast.error((e as Error).message || "Couldn't add the passkey.");
    } finally {
      setBusy(null);
    }
  };
  const remove = async (k: PasskeyInfo) => {
    setBusy(k.id);
    try {
      await removePasskey(getToken, k.id);
      setKeys((list) => list?.filter((x) => x.id !== k.id) ?? null);
      toast.success("Passkey removed");
    } catch (e) {
      toast.error((e as Error).message || "Couldn't remove the passkey.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div data-testid="passkeys">
      <p className="text-sm text-ink-2">Sign in with Face ID, your fingerprint or your device PIN instead of typing a password. The private key never leaves your device.</p>
      {keys === null ? (
        <div className="mt-4 space-y-2">
          <div className="skeleton h-14" />
        </div>
      ) : keys.length > 0 ? (
        <ul className="mt-4 divide-y divide-line rounded-[18px] border border-line">
          <AnimatePresence initial={false}>
            {keys.map((k) => (
              <motion.li key={k.id} layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-3 px-4 py-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-accent-tint text-accent">
                  <Fingerprint className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{k.name}</p>
                  <p className="readout">
                    Added {fmt(k.createdAt)} · last used {fmt(k.lastUsedAt)}
                    {k.backedUp ? " · synced" : ""}
                  </p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Remove ${k.name}`} disabled={busy === k.id} onClick={() => remove(k)}>
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className="mt-4 rounded-[18px] border border-dashed border-line px-4 py-3 text-sm text-ink-3">No passkeys yet</p>
      )}
      <Button variant="secondary" size="sm" className="mt-4" onClick={add} disabled={!supported || busy === "add"} data-testid="add-passkey">
        <Plus className="h-4 w-4" strokeWidth={1.75} /> {supported ? "Add a passkey on this device" : "This browser doesn't support passkeys"}
      </Button>
    </div>
  );
}
