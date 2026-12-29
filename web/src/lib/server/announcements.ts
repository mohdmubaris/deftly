import { TOOLS } from "@/lib/tools";
import type { NotificationRecord } from "./store/types";

export interface Announcement {
  id: string;
  title: string;
  body: string;
  at: string;
  href: string | null;
}

/** App links work on the website too: snapdeft://tool/qr opens the QR tool. Anything else that isn't https is dropped. */
export function webLink(link: string | null | undefined): string | null {
  if (!link) return null;
  if (/^https:\/\//i.test(link)) return link;
  const [kind, id] = link.replace(/^snapdeft:\/\//i, "").split("/");
  if (kind === "library") return "/library";
  const tool = kind === "tool" ? TOOLS.find((t) => t.id === id || t.slug === id) : undefined;
  return tool ? `/tools/${tool.slug}` : null;
}

const KEEP_MS = 60 * 86_400_000;

/** What the website's bell may show: messages for everyone from the last 60 days. Never who sent them or delivery details. */
export function publicAnnouncements(list: NotificationRecord[], now = Date.now()): Announcement[] {
  return list
    .filter((n) => n.audience === "all" && n.status !== "failed" && !n.revokedAt && now - Date.parse(n.at) < KEEP_MS)
    .slice(0, 20)
    .map((n) => ({ id: n.id ?? n.at, title: n.title, body: n.body, at: n.at, href: webLink(n.deeplink) }));
}
