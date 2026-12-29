import { announcementsFor, recentMessages } from "@/lib/server/announcements";
import { requireUser } from "@/lib/server/auth";
import { route } from "@/lib/server/http";
import { accountCreatedAt } from "@/lib/server/users";

/** Messages for the bell: signed-in people only, and only what was sent after they joined. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const [since, messages] = await Promise.all([accountCreatedAt(user.uid), recentMessages()]);
  return Response.json({ notifications: announcementsFor(messages, since) }, { headers: { "Cache-Control": "private, no-store" } });
});
