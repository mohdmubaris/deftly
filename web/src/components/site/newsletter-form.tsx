"use client";
import { Check } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { api } from "@/lib/client/api";

export function NewsletterForm({ source = "footer" }: { source?: string }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setState("busy");
    try {
      await api("/api/v1/newsletter", { body: { email, source, website } });
      setState("done");
    } catch (err) {
      setError((err as Error).message);
      setState("idle");
    }
  };

  if (state === "done")
    return (
      <p className="flex h-11 animate-rise items-center gap-2 text-sm text-ink" role="status" data-testid="newsletter-done">
        <Check className="h-4 w-4 text-accent" strokeWidth={2} /> You&apos;re on the list
      </p>
    );
  return (
    <form onSubmit={submit} className="max-w-md">
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Email address
        </label>
        <Input id={id} type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="newsletter-email" />
        {/* Honeypot */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} className="absolute -start-[9999px] h-px w-px opacity-0" />
        <Button type="submit" disabled={state === "busy" || !email} className="h-11" data-testid="newsletter-submit">
          Subscribe
        </Button>
      </div>
      <p className={`mt-2 text-xs ${error ? "text-danger" : "text-ink-3"}`} role={error ? "alert" : undefined}>
        {error ?? "Tips and new tools, about once a month. Unsubscribe any time"}
      </p>
    </form>
  );
}
