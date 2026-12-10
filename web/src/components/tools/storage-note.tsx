"use client";
import { HardDrive, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { keepInBrowser, setKeepInBrowser } from "@/lib/client/local-store";

/** Tells people exactly where their files go, with the "keep in this browser" choice. */
export function StorageNote({ ai }: { ai?: boolean }) {
  const [on, setOn] = useState(true);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read the stored preference after mount
  useEffect(() => setOn(keepInBrowser()), []);
  return (
    <div className="card space-y-4 p-5">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
        <p className="text-sm leading-relaxed text-ink-2">
          {ai ? (
            <>Processing happens in your browser. AI features send only what you choose, securely, and nothing is stored by us afterwards.</>
          ) : (
            <>This tool runs entirely in your browser. Your files never leave your device.</>
          )}{" "}
          <Link href="/privacy" className="font-medium text-accent underline-offset-4 hover:underline">
            Privacy
          </Link>
        </p>
      </div>
      <div className="flex items-start gap-3 border-t border-line pt-4">
        <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-ink-3" />
        <div className="flex-1">
          <Switch
            checked={on}
            onChange={(v) => {
              setOn(v);
              setKeepInBrowser(v);
            }}
            label="Keep results in this browser"
            description="Stored only in this browser so you can find them in My files. Clearing your browser data deletes them."
          />
        </div>
      </div>
    </div>
  );
}
