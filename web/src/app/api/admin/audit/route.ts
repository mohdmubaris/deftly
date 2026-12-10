import { requireAdmin } from "@/lib/server/admins";
import { route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

export const GET = route(async (req) => {
  await requireAdmin(req);
  return Response.json({ entries: await getStore().listAudit(200) });
});
