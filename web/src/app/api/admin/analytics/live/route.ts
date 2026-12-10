import { requireAdmin } from "@/lib/server/admins";
import { readLive } from "@/lib/server/analytics/collector";
import { route } from "@/lib/server/http";

/** Visitors right now (distinct anonymous sessions in the last 5 minutes). Polled every 5 s. */
export const GET = route(async (req) => {
  await requireAdmin(req);
  return Response.json(await readLive());
});
