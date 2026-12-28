import { verifyRegistrationResponse, type RegistrationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { requireUser } from "@/lib/server/auth";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { guessDeviceName, rpConfig } from "@/lib/server/passkeys";
import { getStore } from "@/lib/server/store";

const schema = z.object({ response: z.record(z.string(), z.unknown()), name: z.string().trim().max(40).optional() });

/** Step 2: verify the new credential and save its public key. */
export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true });
  // Secu28: without this, someone could sign up with another person's address, add a passkey and keep
  // access after the real owner signs in (account pre-hijacking, CWE-287).
  if (!user.emailVerified) throw new ApiError("email_not_verified", "Verify your email address before adding a passkey.");
  const body = parseWith(schema, await readJson(req, 64_000));
  const store = getStore();
  const challenge = await store.takeChallenge(`reg:${user.uid}`);
  if (!challenge) throw new ApiError("invalid_request", "That took too long — please try adding the passkey again.");
  const { rpID, origins } = rpConfig(req);
  let result;
  try {
    result = await verifyRegistrationResponse({
      response: body.response as unknown as RegistrationResponseJSON,
      expectedChallenge: challenge,
      expectedOrigin: origins,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
  } catch {
    throw new ApiError("invalid_request", "We couldn't verify that passkey. Please try again.");
  }
  if (!result.verified) throw new ApiError("invalid_request", "We couldn't verify that passkey. Please try again.");
  const { credential, credentialBackedUp } = result.registrationInfo;
  if (await store.getPasskey(credential.id)) throw new ApiError("invalid_request", "This passkey is already saved.");
  const name = body.name || guessDeviceName(req.headers.get("user-agent"));
  await store.putPasskey({
    id: credential.id,
    uid: user.uid,
    email: user.email,
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: credential.transports ?? [],
    name,
    backedUp: credentialBackedUp,
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
  });
  await audit(user.email ?? user.uid, "passkey.add", user.uid, { name });
  return Response.json({ ok: true, id: credential.id, name });
});
