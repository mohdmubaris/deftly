import { requireAdmin } from "@/lib/server/admins";
import { route } from "@/lib/server/http";
import { configuredProviders, PROVIDERS } from "@/lib/server/integrations";
import { utcDay } from "@/lib/server/quota";
import { getSettings } from "@/lib/server/settings";
import { getStore } from "@/lib/server/store";
import { userDirectory } from "@/lib/server/users";

export const GET = route(async (req) => {
  await requireAdmin(req);
  const store = getStore();
  const [users, aiToday, devices, configured, settings, admins] = await Promise.all([
    userDirectory().count(5000),
    store.totalUsage(utcDay()),
    store.countDevices(),
    configuredProviders(),
    getSettings(),
    store.listAdmins(),
  ]);
  return Response.json({
    users,
    aiRequestsToday: aiToday,
    devices,
    integrations: { configured: [...configured], total: PROVIDERS.length },
    toolsEnabled: Object.values(settings.tools).filter((t) => t.enabled).length,
    maintenance: settings.maintenance,
    admins: admins.length,
  });
});
