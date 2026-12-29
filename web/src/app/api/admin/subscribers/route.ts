import { requireAdmin } from "@/lib/server/admins";
import { audit } from "@/lib/server/audit";
import { ApiError, route } from "@/lib/server/http";
import { subscribersToCsv, subscribersToXlsx } from "@/lib/server/newsletter";
import { getStore } from "@/lib/server/store";

/** GET: latest subscribers. GET ?format=csv|xlsx: audited download of the full list. */
export const GET = route(async (req) => {
  const { user } = await requireAdmin(req);
  const store = getStore();
  const format = new URL(req.url).searchParams.get("format");
  if (!format) {
    const [total, list] = await Promise.all([store.countSubscribers(), store.listSubscribers(500)]);
    return Response.json({ total, subscribers: list.map(({ id, email, source, subscribedAt }) => ({ id, email, source, subscribedAt })) });
  }
  if (format !== "csv" && format !== "xlsx") throw new ApiError("invalid_request", "Use csv or xlsx.");
  const list = await store.listSubscribers(50_000);
  await audit(user.email, "newsletter.export", format, { count: list.length });
  const name = `snapdeft-subscribers-${new Date().toISOString().slice(0, 10)}.${format}`;
  const headers = { "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" };
  if (format === "csv") return new Response(subscribersToCsv(list), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  return new Response(new Uint8Array(await subscribersToXlsx(list)), {
    headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  });
});

export const DELETE = route(async (req) => {
  const { user } = await requireAdmin(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{32}$/.test(id)) throw new ApiError("invalid_request", "Unknown subscriber.");
  await getStore().removeSubscriber(id);
  await audit(user.email, "newsletter.remove", id);
  return Response.json({ ok: true });
});
