"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { api } from "@/lib/client/api";

export function Unsubscribe() {
  const q = useSearchParams();
  const id = q.get("id");
  const token = q.get("t");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const valid = Boolean(id && token);

  const go = async () => {
    setState("busy");
    setError(null);
    try {
      await api("/api/v1/newsletter/unsubscribe", { body: { id, token } });
      setState("done");
    } catch (e) {
      setError((e as Error).message);
      setState("idle");
    }
  };

  return (
    <div className="card p-6 sm:p-8">
      <h1 className="text-2xl font-medium tracking-[-0.02em] text-ink">{state === "done" ? "You're unsubscribed" : "Unsubscribe from Snapdeft emails"}</h1>
      <p className="mt-2 text-ink-2">
        {state === "done" ? "Your address has been removed from the newsletter list." : valid ? "We'll remove your address from the newsletter list." : "This link is incomplete. Open the unsubscribe link from the email again."}
      </p>
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      <div className="mt-6">
        {state === "done" || !valid ? (
          <ButtonLink href="/" variant="secondary">
            Back to Snapdeft
          </ButtonLink>
        ) : (
          <Button onClick={go} disabled={state === "busy"}>
            Unsubscribe
          </Button>
        )}
      </div>
    </div>
  );
}
