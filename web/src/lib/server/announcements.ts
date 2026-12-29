import { TOOLS } from "@/lib/tools";
import { getStore } from "./store";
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

/**
 * What one person's bell may show: messages for everyone from the last 60 days, sent after their account
 * was created. Unknown creation time shows nothing. Never who sent them or delivery details.
 */
export function announcementsFor(list: NotificationRecord[], since: string | null, now = Date.now()): Announcement[] {
  const joined = since ? Date.parse(since) : NaN;
  return list
    .filter((n) => Date.parse(n.at) >= joined && n.audience === "all" && n.status !== "failed" && !n.revokedAt && now - Date.parse(n.at) < KEEP_MS)
    .slice(0, 20)
    .map((n) => ({ id: n.id ?? n.at, title: n.title, body: n.body, at: n.at, href: webLink(n.deeplink) }));
}

let recent: { at: number; list: Promise<NotificationRecord[]> } | null = null;

/** The latest messages, kept for 30 seconds so many open pages don't each read the database. */
export function recentMessages(): Promise<NotificationRecord[]> {
  if (!recent || Date.now() - recent.at > 30_000) {
    const list = getStore().listNotifications(50);
    recent = { at: Date.now(), list };
    list.catch(() => (recent = null));
  }
  return recent.list;
}

/** Call after sending, editing or revoking. */
export const forgetRecentMessages = () => void (recent = null);
