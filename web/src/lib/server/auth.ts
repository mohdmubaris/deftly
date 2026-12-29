import "server-only";
import { createHash } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { env } from "./env";
import { adminApp } from "./firebase-admin";
import { ApiError } from "./http";
import { allow } from "./rate-limit";
import { devSessionEmail } from "./dev-accounts";
import { devDirectory } from "./users";

export interface AuthedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name?: string;
  provider?: string;
}

const bearer = (req: Request) => {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m?.[1]?.trim() || null;
};

export const devUid = (email: string) => `dev_${createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 20)}`;

/** Verifies the caller, then applies a blanket limit so one account can't script or scrape the API (CWE-799). */
export async function requireUser(req: Request, opts: { checkRevoked?: boolean } = {}): Promise<AuthedUser> {
  const user = await verifyUser(req, opts);
  if (!allow(`api:${user.uid}`, 300, 60_000)) throw new ApiError("rate_limited", "Too many requests. Try again in a minute.");
  return user;
}

/** Verifies the Firebase ID token from the Authorization header. */
async function verifyUser(req: Request, opts: { checkRevoked?: boolean }): Promise<AuthedUser> {
  const token = bearer(req);
  if (!token) throw new ApiError("unauthorized", "Sign in to use this feature.");

  if (env.devAuth && token.startsWith("devs_")) {
    // Local development only: a session token issued after an email + password sign-in.
    const email = devSessionEmail(token);
    if (!email) throw new ApiError("unauthorized", "Your session has ended. Sign in again.");
    const uid = devUid(email);
    const record = devDirectory().touch(uid, email);
    if (record.disabled) throw new ApiError("unauthorized", "This account is disabled.");
    return { uid, email, emailVerified: true, provider: "dev" };
  }

  const app = adminApp();
  if (!app) {
    throw new ApiError("backend_not_configured", "Sign-in isn't configured on the server yet.");
  }
  try {
    const decoded = await getAuth(app).verifyIdToken(token, opts.checkRevoked ?? false);
    return {
      uid: decoded.uid,
      email: decoded.email?.toLowerCase() ?? null,
      emailVerified: decoded.email_verified === true,
      name: decoded.name as string | undefined,
      provider: decoded.firebase?.sign_in_provider,
    };
  } catch {
    throw new ApiError("unauthorized", "Your session has expired. Please sign in again.");
  }
}
