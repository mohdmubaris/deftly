import "server-only";
import { getMessaging } from "firebase-admin/messaging";
import { adminApp } from "./firebase-admin";

export interface PushMessage {
  title: string;
  body: string;
  audience: "all" | "ios" | "android";
  deeplink?: string | null;
  campaignId: string;
}

/** True when real FCM delivery is available (Firebase Admin configured). */
export const pushAvailable = () => Boolean(adminApp());

export async function subscribeToken(token: string, topics: string[]) {
  const app = adminApp();
  if (!app) return;
  await Promise.all(topics.map((t) => getMessaging(app).subscribeToTopic([token], t)));
}

export async function unsubscribeToken(token: string, topics: string[]) {
  const app = adminApp();
  if (!app) return;
  await Promise.all(topics.map((t) => getMessaging(app).unsubscribeFromTopic([token], t)));
}

/** Sends to the topic for the audience. Returns the FCM message id, or null when simulated. */
export async function sendPush(msg: PushMessage): Promise<string | null> {
  const app = adminApp();
  if (!app) return null;
  const data: Record<string, string> = { type: "broadcast", campaignId: msg.campaignId };
  if (msg.deeplink) data.deeplink = msg.deeplink;
  return getMessaging(app).send({
    topic: msg.audience,
    notification: { title: msg.title, body: msg.body },
    data,
    apns: { payload: { aps: { sound: "default", "mutable-content": 1 } } },
    android: { priority: "high", notification: { channelId: "announcements" } },
  });
}
