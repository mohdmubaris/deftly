"use client";
import { Check, Cloud, Globe, Link2, Lock, Share2, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { filesOf, type Board } from "@/lib/boards/model";
import { useBoardOptions } from "@/lib/client/config";
import { emailOf, endSharing, personKey, readAccess, saveAccess, type Access, type Me, type Role, type Tree } from "@/lib/client/live";
import { cn } from "@/lib/utils/cn";

const seg = (on: boolean) => cn("h-11 flex-1 rounded-[12px] text-sm font-medium transition-colors", on ? "bg-ink text-paper" : "text-ink-2 hover:text-ink");
export const boardLink = (id: string) => `${window.location.origin}/boards?b=${id}`;

/** Who can open the board. Only its owner sees this. */
export function SharePanel({ board, me, tree, driveOn, driveAvailable, onConnectDrive, onLive }: { board: Board; me: Me; tree: () => Promise<Tree>; driveOn: boolean; driveAvailable: boolean; onConnectDrive: () => void; onLive: (on: boolean) => void }) {
  const { publicLink, maxPeople, sharing } = useBoardOptions();
  const [access, setAccess] = useState<Access | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("edit");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const files = board.items.flatMap(filesOf).length;

  useEffect(() => {
    let on = true;
    void (async () => {
      try {
        const t = await tree();
        const a = board.live ? await readAccess(t, board.id).catch(() => null) : null;
        if (on) {
          setAccess(a);
          setState("ready");
        }
      } catch {
        if (on) setState("failed");
      }
    })();
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loads once when opened
  }, []);

  const save = async (next: Pick<Access, "link" | "people">) => {
    if (busy) return false;
    setBusy(true);
    if (!publicLink) next = { ...next, link: undefined };
    try {
      const t = await tree();
      const full: Access = { owner: me.uid, by: me.name.slice(0, 80) || "Someone", ...next };
      if (!full.link && !Object.keys(full.people ?? {}).length) {
        await endSharing(t, board.id, access);
        setAccess(null);
        onLive(false);
      } else {
        await saveAccess(t, board.id, board.name, access, full);
        setAccess(full);
        onLive(true);
      }
      return true;
    } catch {
      toast.error("Couldn't change sharing. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const invite = async () => {
    const key = personKey(email);
    if (!key) return void toast.error("Please check that email address.");
    if (!(key in (access?.people ?? {})) && Object.keys(access?.people ?? {}).length >= maxPeople) return void toast.error(`You can add up to ${maxPeople} people to a board.`);
    if (me.email && key === personKey(me.email)) return void toast("That's you. You already own this board.");
    if (await save({ link: access?.link, people: { ...access?.people, [key]: role } })) {
      setEmail("");
      toast("Added. Now send them the link.");
    }
  };
  const copy = async () => {
    await navigator.clipboard.writeText(boardLink(board.id)).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  const people = Object.entries(access?.people ?? {});
  const on = !!access;

  return (
    <div data-testid="share-panel">
      <h2 className="truncate pe-10 text-lg font-semibold text-ink">Share “{board.name || "this board"}”</h2>
      {state === "failed" ? (
        <p role="alert" className="mt-3 text-[15px] leading-6 text-ink-2">Sharing isn&apos;t available right now. Check your connection and try again.</p>
      ) : (
        <fieldset disabled={state === "loading"} className="min-w-0">
          {!sharing && <p className="mt-3 text-[15px] leading-6 text-ink-2">Sharing is paused right now. Only you can open this board.</p>}
          <form
            className="mt-4"
            onSubmit={(e) => {
              e.preventDefault();
              void invite();
            }}
          >
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" aria-label="Email of the person to add" placeholder="Add a person by email" className="h-12 w-full rounded-[14px] border border-line bg-surface px-4 text-base text-ink outline-none focus:border-accent" />
            <div className="mt-2 flex gap-2">
              <div role="group" aria-label="What they can do" className="flex flex-1 rounded-[14px] border border-line bg-surface p-0.5">
                <button type="button" aria-pressed={role === "edit"} onClick={() => setRole("edit")} className={seg(role === "edit")}>Can edit</button>
                <button type="button" aria-pressed={role === "view"} onClick={() => setRole("view")} className={seg(role === "view")}>Can view</button>
              </div>
              <Button type="submit" size="lg" disabled={!email.trim() || busy} data-testid="share-add"><UserPlus className="h-4 w-4" /> Add</Button>
            </div>
          </form>

          <ul className="mt-4 grid gap-1" aria-label="People with access">
            <li className="flex h-12 items-center gap-3">
              <Face name={me.name} />
              <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{me.name} (you)</span>
              <span className="text-sm text-ink-2">Owner</span>
            </li>
            {people.map(([k, r]) => (
              <li key={k} className="flex h-12 items-center gap-3">
                <Face name={emailOf(k)} />
                <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{emailOf(k)}</span>
                <select aria-label={`Access for ${emailOf(k)}`} value={r} onChange={(e) => void save({ link: access?.link, people: { ...access?.people, [k]: e.target.value as Role } })} className="h-10 rounded-[12px] border border-line bg-surface px-2 text-sm text-ink">
                  <option value="edit">Can edit</option>
                  <option value="view">Can view</option>
                </select>
                <button type="button" aria-label={`Remove ${emailOf(k)}`} onClick={() => void save({ link: access?.link, people: Object.fromEntries(people.filter(([x]) => x !== k)) })} className="grid h-10 w-9 place-items-center text-ink-2 hover:text-danger">
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>

          {publicLink && <div className="mt-3 rounded-[18px] border border-line bg-surface p-3">
            <p className="flex items-center gap-2 px-1 text-[15px] font-medium text-ink">
              {access?.link ? <Globe className="h-[18px] w-[18px] text-accent" strokeWidth={1.75} /> : <Lock className="h-[18px] w-[18px] text-ink-2" strokeWidth={1.75} />} Everyone with the link
            </p>
            <div role="group" aria-label="Everyone with the link" className="mt-2 flex rounded-[14px] bg-surface-2 p-0.5">
              {([[undefined, "No access"], ["view", "Can view"], ["edit", "Can edit"]] as const).map(([v, label]) => (
                <button key={label} type="button" data-testid={`link-${v ?? "off"}`} aria-pressed={access?.link === v} onClick={() => access?.link !== v && void save({ link: v, people: access?.people })} className={seg(access?.link === v)}>
                  {label}
                </button>
              ))}
            </div>
          </div>}

          <div className="mt-3 flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" disabled={!on} onClick={() => void copy()} data-testid="copy-link">
              {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />} {copied ? "Copied" : "Copy link"}
            </Button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <Button size="lg" className="flex-1" disabled={!on} onClick={() => void navigator.share({ title: board.name, url: boardLink(board.id) }).catch(() => undefined)}>
                <Share2 className="h-4 w-4" /> Send
              </Button>
            )}
          </div>

          {on && files > 0 && !driveOn && driveAvailable && (
            <div className="mt-3 rounded-[18px] bg-warning/12 p-3.5 text-sm leading-5 text-ink">
              Your {files === 1 ? "file is" : `${files} files are`} only on this device, so others see the name but can&apos;t open {files === 1 ? "it" : "them"}.
              <Button size="sm" className="mt-2.5" onClick={onConnectDrive}><Cloud className="h-4 w-4" /> Connect Google Drive</Button>
            </div>
          )}
          <p className="mt-3 text-xs leading-5 text-ink-2">
            People sign in with a free account to open it. While a board is shared, its text and layout are kept in our live service so you can work together. Photos and files stay in your Google Drive, where anyone who has the file&apos;s link can open it. Stop sharing and all of that ends.
          </p>
          {on && (
            <Button variant="ghost" className="mt-1 !text-danger" disabled={busy} onClick={() => void save({})} data-testid="stop-sharing">Stop sharing</Button>
          )}
        </fieldset>
      )}
    </div>
  );
}

export function Face({ name, color, className }: { name: string; color?: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-semibold uppercase text-ink", className)} style={color ? { background: color, color: "#fff" } : undefined}>
      {name.trim().charAt(0) || "?"}
    </span>
  );
}
