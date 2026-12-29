import { generateRegistrationOptions } from "@simplewebauthn/server";
import { requireUser } from "@/lib/server/auth";
import { ApiError, route } from "@/lib/server/http";
import { CHALLENGE_TTL_MS, RP_NAME, rpConfig } from "@/lib/server/passkeys";
import { getStore } from "@/lib/server/store";

/** Step 1 of adding a passkey to a signed-in account. */
export const POST = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true });
  // Secu28: without this, someone could sign up with another person's address, add a passkey and keep
  // access after the real owner signs in (account pre-hijacking, CWE-287).
  if (!user.emailVerified) throw new ApiError("email_not_verified", "Verify your email address before adding a passkey.");
  const { rpID } = rpConfig(req);
  const store = getStore();
  const existing = await store.listPasskeys(user.uid);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userName: user.email ?? user.uid,
    userDisplayName: user.name ?? user.email ?? "Snapdeft user",
    userID: new TextEncoder().encode(user.uid),
    attestationType: "none",
    excludeCredentials: existing.map((k) => ({ id: k.id, transports: k.transports })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    timeout: CHALLENGE_TTL_MS,
  });
  await store.putChallenge(`reg:${user.uid}`, options.challenge, Date.now() + CHALLENGE_TTL_MS);
  return Response.json(options);
});
