import { requireAdmin } from "@/lib/server/admins";
import { env } from "@/lib/server/env";
import { route } from "@/lib/server/http";
import { pushAvailable } from "@/lib/server/push";
import { getStore } from "@/lib/server/store";

export const GET = route(async (req) => {
  const { user, role } = await requireAdmin(req);
  return Response.json({
    email: user.email,
    role,
    backend: getStore().kind,
    pushDelivery: pushAvailable() ? "fcm" : "simulated",
    encryption: env.encryptionKey ? "configured" : env.isProd ? "missing" : "development-key",
  });
});
