import "server-only";
import type { BoardOptions } from "@/lib/boards/options";
import { adminApp } from "./firebase-admin";
import { ApiError } from "./http";

/** Same key as in the browser (lib/client/live.ts) and the database rules: Firebase keys can't hold dots. */
const personKey = (email: string) => email.toLowerCase().replaceAll(".", ",");

/** One admin request to the live database; null when there is none (local testing). */
async function live(path: string, method: "GET" | "PUT" | "PATCH", body?: unknown): Promise<unknown> {
  const url = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  const credential = adminApp()?.options.credential;
  if (!url || !credential) return null;
  const { access_token } = await credential.getAccessToken();
  const r = await fetch(`${url}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`live database answered ${r.status}`);
  return r.json();
}

/** Ends sharing of every board a person owns and forgets who was invited, when their account is deleted. */
export async function forgetSharedBoards(uid: string, email: string | null) {
  const mine = ((await live(`access.json?orderBy=${encodeURIComponent('"owner"')}&equalTo=${encodeURIComponent(JSON.stringify(uid))}`, "GET")) ?? {}) as Record<string, { people?: Record<string, string> }>;
  const gone: Record<string, null> = {};
  for (const [id, a] of Object.entries(mine)) {
    for (const p of ["access", "boards", "here"]) gone[`${p}/${id}`] = null;
    for (const who of Object.keys(a.people ?? {})) gone[`invited/${who}/${id}`] = null;
  }
  if (email) gone[`invited/${personKey(email)}`] = null;
  if (Object.keys(gone).length) await live(".json", "PATCH", gone);
}

/** Tells the live database whether boards may be shared, so its own rules refuse it too and hiding the button is not the only guard. */
export async function applySharingRules(b: Pick<BoardOptions, "enabled" | "sharing" | "publicLink">) {
  const off = !b.enabled || !b.sharing;
  try {
    await live("config.json", "PUT", { sharingOff: off, linkOff: off || !b.publicLink });
  } catch (e) {
    console.error("[snapdeft] sharing switch failed", e);
    throw new ApiError("internal", "Couldn't change board sharing, so nothing was saved. Try again in a minute.");
  }
}
