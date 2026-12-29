"use client";
/**
 * System notifications for reminders. Honest about the web: a browser tab can only remind you while
 * the site (or installed web app) is open. Notification Triggers are used where a browser supports them.
 */

export type NotifyState = "granted" | "denied" | "default" | "unsupported";

export function notifyState(): NotifyState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission as NotifyState;
}

/** Ask for permission (call from a tap, after explaining why). */
export async function requestNotify(): Promise<NotifyState> {
  if (notifyState() === "unsupported") return "unsupported";
  try {
    return (await Notification.requestPermission()) as NotifyState;
  } catch {
    return notifyState();
  }
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return (await navigator.serviceWorker.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

/** Shows a notification now (via the service worker when there is one). Returns false if it couldn't. */
export async function showSystemNotification(title: string, body: string, tag: string, url = "/tools/notes"): Promise<boolean> {
  if (notifyState() !== "granted") return false;
  const opts: NotificationOptions = { body, tag, icon: "/icon-192.png", badge: "/favicon-32.png", data: { url } };
  const reg = await registration();
  try {
    if (reg) {
      await reg.showNotification(title, opts);
      return true;
    }
    const n = new Notification(title, opts);
    n.onclick = () => {
      window.focus();
      if (url !== "/tools/notes") window.location.assign(url);
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

/** True when the browser can schedule a notification for later (Notification Triggers, behind a flag in Chromium). */
export function triggersSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window && "showTrigger" in Notification.prototype && "TimestampTrigger" in window;
}

/**
 * Schedules a notification at `at` using Notification Triggers, so it can show even if the tab is closed.
 * Needs a service worker; silently does nothing elsewhere.
 */
export async function scheduleTriggered(title: string, body: string, tag: string, at: number): Promise<boolean> {
  if (!triggersSupported() || notifyState() !== "granted") return false;
  const reg = await registration();
  if (!reg) return false;
  try {
    const Trigger = (window as unknown as { TimestampTrigger: new (t: number) => unknown }).TimestampTrigger;
    await reg.showNotification(title, { body, tag, icon: "/icon-192.png", showTrigger: new Trigger(at) } as NotificationOptions);
    return true;
  } catch {
    return false;
  }
}

export function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
  } catch {
    /* ignore */
  }
}
