import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { ApiError, route } from "@/lib/server/http";
import { CHALLENGE_TTL_MS, newChallengeKey, rpConfig } from "@/lib/server/passkeys";
import { allow, clientIp } from "@/lib/server/rate-limit";
import { getStore } from "@/lib/server/store";

/** Public. Step 1 of signing in with a passkey (discoverable credentials — no email needed). */
export const POST = route(async (req) => {
  if (!allow(`pk-opt:${clientIp(req)}`, 30, 60_000)) throw new ApiError("rate_limited", "Too many attempts. Please wait a minute.");
  const { rpID } = rpConfig(req);
  const options = await generateAuthenticationOptions({ rpID, userVerification: "required", timeout: CHALLENGE_TTL_MS });
  const challengeId = newChallengeKey();
  await getStore().putChallenge(`auth:${challengeId}`, options.challenge, Date.now() + CHALLENGE_TTL_MS);
  return Response.json({ challengeId, options });
});
