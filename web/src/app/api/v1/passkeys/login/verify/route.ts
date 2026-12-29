import { verifyAuthenticationResponse, type AuthenticationResponseJSON } from "@simplewebauthn/server";
import { devIssueSession } from "@/lib/server/dev-accounts";
import { getAuth } from "firebase-admin/auth";
import { z } from "zod";
import { env } from "@/lib/server/env";
import { adminApp } from "@/lib/server/firebase-admin";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { rpConfig } from "@/lib/server/passkeys";
import { allow, clientIp } from "@/lib/server/rate-limit";
import { getStore } from "@/lib/server/store";
import { devDirectory } from "@/lib/server/users";

const schema = z.object({
  challengeId: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/),
  response: z.object({ id: z.string().min(1).max(1024) }).passthrough(),
});

const FAIL = "That passkey didn't work. Try again or use another way to sign in.";

/**
 * Public. Step 2: verify the signature and return a Firebase custom token
 * (clients call signInWithCustomToken). In local development it returns a dev token instead.
 */
export const POST = route(async (req) => {
  if (!allow(`pk-ver:${clientIp(req)}`, 20, 60_000)) throw new ApiError("rate_limited", "Too many attempts. Please wait a minute.");
  const body = parseWith(schema, await readJson(req, 64_000));
  const store = getStore();
  const challenge = await store.takeChallenge(`auth:${body.challengeId}`);
  if (!challenge) throw new ApiError("unauthorized", "That took too long — please try again.");
  const rec = await store.getPasskey(body.response.id);
  if (!rec) throw new ApiError("not_found", "That passkey isn't linked to a Snapdeft account any more. Pick another one or use another way to sign in.");
  const { rpID, origins } = rpConfig(req);
  let result;
  try {
    result = await verifyAuthenticationResponse({
      response: body.response as unknown as AuthenticationResponseJSON,
      expectedChallenge: challenge,
      expectedOrigin: origins,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: { id: rec.id, publicKey: new Uint8Array(Buffer.from(rec.publicKey, "base64url")), counter: rec.counter, transports: rec.transports },
    });
  } catch {
    throw new ApiError("unauthorized", FAIL);
  }
  if (!result.verified) throw new ApiError("unauthorized", FAIL);
  await store.putPasskey({ ...rec, counter: result.authenticationInfo.newCounter, lastUsedAt: new Date().toISOString() });

  const app = adminApp();
  if (app) {
    const auth = getAuth(app);
    const u = await auth.getUser(rec.uid).catch(() => null);
    if (!u || u.disabled) throw new ApiError("unauthorized", "This account is unavailable.");
    return Response.json({ customToken: await auth.createCustomToken(rec.uid, { signInMethod: "passkey" }) });
  }
  if (env.devAuth && rec.email) {
    const u = devDirectory().users.get(rec.uid);
    if (u?.disabled) throw new ApiError("unauthorized", "This account is unavailable.");
    const devToken = devIssueSession(rec.email);
    if (!devToken) throw new ApiError("unauthorized", "This account is unavailable.");
    return Response.json({ devToken, email: rec.email });
  }
  throw new ApiError("backend_not_configured", "Sign-in isn't configured on the server yet.");
});
