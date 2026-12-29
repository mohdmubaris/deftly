import "server-only";
import { randomBytes } from "node:crypto";
import { env } from "./env";
import { ApiError } from "./http";

/**
 * Passkeys (WebAuthn) for the website (Windows Hello, Touch ID, Android, iCloud Keychain…),
 * the iOS app (ASAuthorization, needs the webcredentials Associated Domain) and the
 * Android app (Credential Manager, needs /.well-known/assetlinks.json).
 */
export const CHALLENGE_TTL_MS = 5 * 60_000;
export const RP_NAME = "Snapdeft";

const list = (v: string | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "";

export function rpConfig(req: Request): { rpID: string; origins: string[] } {
  if (env.isProd) {
    const site = siteUrl();
    const rpID = process.env.PASSKEY_RP_ID || (site ? new URL(site).hostname : "");
    if (!rpID) throw new ApiError("backend_not_configured", "Passkeys aren't set up on the server yet.");
    // Native apps present their own origin: iOS uses the site origin; Android uses android:apk-key-hash:<sha256>.
    const origins = [...new Set([...(site ? [new URL(site).origin] : []), ...list(process.env.PASSKEY_ORIGINS), ...list(process.env.PASSKEY_ANDROID_ORIGINS)])];
    return { rpID, origins };
  }
  // Development: trust the request's own origin (localhost).
  const u = new URL(req.url);
  return { rpID: u.hostname, origins: [u.origin, ...list(process.env.PASSKEY_ANDROID_ORIGINS)] };
}

export const newChallengeKey = () => randomBytes(18).toString("base64url");

/** Friendly default name for a new passkey from the browser/app user agent. */
export function guessDeviceName(ua: string | null): string {
  const s = ua ?? "";
  if (/SnapdeftApp\/ios|iPhone/i.test(s)) return "iPhone";
  if (/iPad/i.test(s)) return "iPad";
  if (/SnapdeftApp\/android|Android/i.test(s)) return "Android";
  if (/Windows/i.test(s)) return "Windows Hello";
  if (/Mac OS X|Macintosh/i.test(s)) return "Mac";
  return "Passkey";
}
