import { connection } from "next/server";
import { publicAnnouncements } from "@/lib/server/announcements";
import { route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

/** Messages for the bell on the website. Public and the same for everyone, so our edge cache keeps it for a minute (browsers always ask again, so edits show up). */
export const GET = route(async () => {
  await connection();
  const notifications = publicAnnouncements(await getStore().listNotifications(50));
  return Response.json({ notifications }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } });
});
