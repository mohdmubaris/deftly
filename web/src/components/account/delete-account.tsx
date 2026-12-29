"use client";
import { CircleCheck, Smartphone, Trash } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { haptic } from "@/lib/client/haptics";
import { clearAllLocalData } from "@/lib/client/local-store";
import { site } from "@/lib/site";

export function DeleteAccount() {
  const auth = useAuth();
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [wipeLocal, setWipeLocal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await api("/api/v1/me", { method: "DELETE", token: () => auth.getToken(true) });
      if (wipeLocal) await clearAllLocalData();
      await auth.signOut();
      haptic("success");
      setDone(true);
    } catch (e) {
      haptic("error");
      const msg = e instanceof ApiClientError && e.status === 401 ? "For your security, please sign in again, then delete your account." : e instanceof Error ? e.message : "Something went wrong.";
      toast.error("Couldn't delete your account", { description: msg });
      if (e instanceof ApiClientError && e.status === 401) {
        await auth.signOut();
        router.push("/sign-in?next=/account/delete");
      }
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="card p-8 text-center" data-testid="delete-done">
        <CircleCheck className="mx-auto h-10 w-10 text-success" />
        <h2 className="mt-3 text-xl font-medium text-ink">Your account has been deleted</h2>
        <p className="mt-1 text-ink-2">Thanks for trying Snapdeft. You can keep using the on-device tools without an account.</p>
        <ButtonLink href="/" className="mt-5">
          Back to Snapdeft
        </ButtonLink>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="card p-6">
        <h2 className="text-lg font-medium text-ink">What gets deleted</h2>
        <ul className="mt-3 list-disc space-y-1.5 ps-5 text-ink-2">
          <li>Your sign-in account (Apple, Google or email) for Snapdeft.</li>
          <li>Your AI usage counters, registered devices for notifications and any admin role.</li>
          <li>Nothing else — we never stored your files, scans or recordings on our servers.</li>
        </ul>
        <p className="mt-3 text-sm text-ink-3">Files saved on your phone, in your iCloud Drive or in your Downloads folder stay where they are. This can&apos;t be undone.</p>
      </div>

      {auth.loading ? (
        <LensLoader className="mx-auto" />
      ) : auth.user ? (
        <div className="card border-danger/30 p-6">
          <p className="text-ink">
            Signed in as <strong>{auth.user.email}</strong>
          </p>
          <label className="mt-4 flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" className="mt-1 accent-[var(--accent)]" checked={wipeLocal} onChange={(e) => setWipeLocal(e.target.checked)} />
            Also delete everything kept in this browser (My files, boards, scan history, recordings)
          </label>
          <Field label={'Type DELETE to confirm'} htmlFor="confirm-delete" className="mt-4">
            <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" data-testid="confirm-delete" />
          </Field>
          <Button variant="danger" className="mt-4" disabled={confirm.trim().toUpperCase() !== "DELETE" || busy} onClick={remove} data-testid="confirm-delete-button">
            {busy ? <LensLoader size={20} /> : <Trash className="h-4 w-4" />} Permanently delete my account
          </Button>
        </div>
      ) : (
        <div className="card p-6">
          <p className="font-semibold text-ink">Sign in to delete your account</p>
          <p className="mt-1 text-ink-2">We need to confirm it&apos;s you first.</p>
          <ButtonLink href="/sign-in?next=/account/delete" className="mt-4" size="sm">
            Sign in
          </ButtonLink>
        </div>
      )}

      <div className="card flex items-start gap-3 p-6">
        <Smartphone className="mt-0.5 h-5 w-5 text-accent" />
        <p className="text-sm text-ink-2">
          In the iPhone or Android app: <strong className="text-ink">More → Account → Delete account</strong>. Can&apos;t sign in? Email{" "}
          <a href={`mailto:${site.privacyEmail}?subject=Delete%20my%20Snapdeft%20account`} className="text-accent underline">
            {site.privacyEmail}
          </a>{" "}
          from your account&apos;s email address and we&apos;ll delete it within 30 days.
        </p>
      </div>
    </div>
  );
}
