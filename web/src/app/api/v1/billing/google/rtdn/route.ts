import { authorizeRtdn, handleRtdn } from "@/lib/server/billing/google";
import { readJson, route } from "@/lib/server/http";

/** Google Play real-time developer notifications (Pub/Sub push). OIDC token or ?token= shared secret. */
export const POST = route(async (req) => {
  await authorizeRtdn(req);
  const result = await handleRtdn((await readJson(req, 100_000)) as Parameters<typeof handleRtdn>[0]);
  return Response.json({ received: true, result });
});
