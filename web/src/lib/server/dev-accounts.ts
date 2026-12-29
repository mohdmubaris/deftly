import "server-only";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { env } from "./env";

/**
 * Local-development accounts, used only when Firebase isn't configured and SNAPDEFT_DEV_AUTH=1
 * (never in production — env.devAuth is false there). Behaves like a real sign-in:
 * an account needs a password (scrypt-hashed), and sign-in returns a random session token.
 * Stored in web/.dev-data/ (git-ignored) so a server restart doesn't sign everyone out.
 */
interface Account { email: string; name: string; salt: string; hash: string; createdAt: string }
interface Session { email: string; expiresAt: number }
interface Db { accounts: Record<string, Account>; sessions: Record<string, Session> }

const FILE = path.join(process.cwd(), process.env.SNAPDEFT_DEV_DATA_DIR ?? ".dev-data", "accounts.json");
const SESSION_MS = 30 * 24 * 3600 * 1000;
const g = globalThis as unknown as { __snapdeftDevDb?: Db };

function db(): Db {
  if (g.__snapdeftDevDb) return g.__snapdeftDevDb;
  try {
    if (process.env.VITEST) throw new Error("tests stay in memory");
    g.__snapdeftDevDb = JSON.parse(readFileSync(FILE, "utf8")) as Db;
  } catch {
    g.__snapdeftDevDb = { accounts: {}, sessions: {} };
  }
  return g.__snapdeftDevDb;
}
function save() {
  if (process.env.VITEST) return;
  try {
    mkdirSync(path.dirname(FILE), { recursive: true });
    writeFileSync(FILE, JSON.stringify(db()), { mode: 0o600 });
  } catch {
    /* read-only FS: keep in memory */
  }
}
const hashPw = (pw: string, salt: string) => scryptSync(pw, salt, 64).toString("hex");
const tokenKey = (t: string) => createHash("sha256").update(t).digest("hex");

function assertEnabled() {
  if (!env.devAuth) throw new Error("Development sign-in is disabled.");
}

export type DevAuthResult = { ok: true; token: string; email: string; name: string } | { ok: false; reason: "exists" | "invalid" };

export function devSignUp(email: string, password: string, name: string): DevAuthResult {
  assertEnabled();
  const d = db();
  if (d.accounts[email]) return { ok: false, reason: "exists" };
  const salt = randomBytes(16).toString("hex");
  d.accounts[email] = { email, name: name || email.split("@")[0], salt, hash: hashPw(password, salt), createdAt: new Date().toISOString() };
  return issue(email);
}

export function devSignIn(email: string, password: string): DevAuthResult {
  assertEnabled();
  const a = db().accounts[email];
  // Hash even when the account is missing so timing doesn't reveal which emails exist.
  const salt = a?.salt ?? "0".repeat(32);
  const got = Buffer.from(hashPw(password, salt), "hex");
  const want = Buffer.from(a?.hash ?? "0".repeat(128), "hex");
  if (!a || !timingSafeEqual(got, want)) return { ok: false, reason: "invalid" };
  return issue(email);
}

function issue(email: string): DevAuthResult {
  const d = db();
  const token = `devs_${randomBytes(32).toString("base64url")}`;
  d.sessions[tokenKey(token)] = { email, expiresAt: Date.now() + SESSION_MS };
  for (const [k, s] of Object.entries(d.sessions)) if (s.expiresAt < Date.now()) delete d.sessions[k];
  save();
  return { ok: true, token, email, name: d.accounts[email]?.name ?? email.split("@")[0] };
}

/** Email for a valid session token, else null. */
export function devSessionEmail(token: string): string | null {
  if (!env.devAuth || !token.startsWith("devs_")) return null;
  const s = db().sessions[tokenKey(token)];
  if (!s || s.expiresAt < Date.now()) return null;
  return s.email;
}

export function devSignOut(token: string) {
  if (!env.devAuth) return;
  delete db().sessions[tokenKey(token)];
  save();
}

/** For passkey sign-in in development: a session for an existing account. */
export function devIssueSession(email: string): string | null {
  if (!env.devAuth) return null;
  const r = issue(email);
  return r.ok ? r.token : null;
}

export function devRemoveAccount(email: string) {
  if (!env.devAuth) return;
  const d = db();
  delete d.accounts[email];
  for (const [k, s] of Object.entries(d.sessions)) if (s.email === email) delete d.sessions[k];
  save();
}

export function devChangePassword(email: string, current: string, next: string): boolean {
  assertEnabled();
  if (!devSignIn(email, current).ok) return false;
  const a = db().accounts[email];
  a.salt = randomBytes(16).toString("hex");
  a.hash = hashPw(next, a.salt);
  save();
  return true;
}
