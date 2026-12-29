"use client";
import { Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS = "snapdeft.notes.installHint";

/** "Pin to home screen" hint: the install button where the browser offers one, instructions on iPhone. */
export function InstallHint() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [state, setState] = useState<"hidden" | "ios" | "generic">("hidden");

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    if (standalone || localStorage.getItem(DISMISS) === "1") return;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- platform detection after mount
    setState(ios ? "ios" : "generic");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (state === "hidden") return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS, "1");
    setState("hidden");
  };
  return (
    <div className="relative flex items-start gap-3 rounded-[24px] border border-line bg-surface-2 p-4 pe-12">
      <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
      <div className="text-sm text-ink-2">
        <p className="font-semibold text-ink">Pin Snapdeft to your home screen</p>
        {state === "ios" ? (
          <p className="mt-0.5">In Safari, tap Share, then “Add to Home Screen”. Your notes open in one tap, like an app.</p>
        ) : evt ? (
          <p className="mt-0.5">Install Snapdeft to open your notes and to-dos in one tap, in their own window.</p>
        ) : (
          <p className="mt-0.5">Use your browser menu → “Install app” or “Add to Home screen” to open your notes in one tap.</p>
        )}
        {evt && (
          <Button
            size="sm"
            className="mt-2"
            onClick={async () => {
              await evt.prompt();
              const { outcome } = await evt.userChoice;
              if (outcome === "accepted") dismiss();
              setEvt(null);
            }}
          >
            Install
          </Button>
        )}
      </div>
      <button type="button" aria-label="Hide" onClick={dismiss} className="absolute end-3 top-3 grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-surface">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
