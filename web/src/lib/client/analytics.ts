"use client";

/**
 * First-party, cookieless usage statistics.
 * - Anonymous random session id kept in sessionStorage only (gone when the tab closes).
 * - No cookies, no user ids, no emails; the server stores aggregated counters, never IPs.
 * - Nothing is sent when the browser signals Global Privacy Control or Do Not Track.
 *
 * Use from any feature:  track("tool_use", { tool: "qr", action: "download" })
 *                        track("ai_use", { feature: "pdf-chat" })
 */
export type TrackEvent = "pageview" | "tool_open" | "tool_use" | "ai_use" | "signup" | "ping";
export interface TrackProps {
  path?: string;
  ref?: string;
  utm?: { source?: string; medium?: string; campaign?: string };
  /** Tool id from lib/tools (e.g. "qr", "recorder"). */
  tool?: string;
  /** Short slug, e.g. "download", "export-pdf". */
  action?: string;
  /** AI feature slug, e.g. "pdf-chat", "transcribe". */
  feature?: string;
  /** Sign-up method: email, google, apple, passkey. */
  method?: string;
}

const ENDPOINT = "/api/v1/collect";
const SID_KEY = "snapdeft.sid";
const SEEN_KEY = "snapdeft.sid.seen";
const queue: (TrackProps & { type: TrackEvent; newSession?: boolean })[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let memorySid: string | null = null;
let memorySeen = false;
let listening = false;

export function analyticsOptedOut(): boolean {
  if (typeof navigator === "undefined") return true;
  const n = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const w = window as Window & { doNotTrack?: string };
  return n.globalPrivacyControl === true || n.doNotTrack === "1" || n.doNotTrack === "yes" || w.doNotTrack === "1" || n.msDoNotTrack === "1";
}

function randomId(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function session(): { sid: string; isNew: boolean } {
  try {
    let sid = sessionStorage.getItem(SID_KEY);
    if (!sid) {
      sid = randomId();
      sessionStorage.setItem(SID_KEY, sid);
    }
    const isNew = sessionStorage.getItem(SEEN_KEY) !== "1";
    if (isNew) sessionStorage.setItem(SEEN_KEY, "1");
    return { sid, isNew };
  } catch {
    memorySid ??= randomId();
    const isNew = !memorySeen;
    memorySeen = true;
    return { sid: memorySid, isNew };
  }
}

function send(body: string) {
  try {
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
  } catch {
    /* fall through */
  }
  void fetch(ENDPOINT, { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" }, credentials: "omit" }).catch(() => undefined);
}

export function flushAnalytics() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length) return;
  let sid: string;
  try {
    sid = sessionStorage.getItem(SID_KEY) ?? memorySid ?? randomId();
  } catch {
    sid = memorySid ?? randomId();
  }
  while (queue.length) send(JSON.stringify({ sid, platform: "web", events: queue.splice(0, 20) }));
}

function listen() {
  if (listening) return;
  listening = true;
  addEventListener("pagehide", flushAnalytics);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flushAnalytics());
}

const slug = (v: string | undefined) => (v ? v.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || undefined : undefined);
const short = (v: string | null | undefined) => (v ? v.replace(/[^\w .\-+@/]/g, "").trim().slice(0, 60) || undefined : undefined);

/** Queues an anonymous event; batched and sent with navigator.sendBeacon. Never throws. */
export function track(type: TrackEvent, props: TrackProps = {}) {
  try {
    if (typeof window === "undefined" || analyticsOptedOut()) return;
    const { isNew } = session();
    queue.push({
      type,
      ...props,
      tool: slug(props.tool),
      action: slug(props.action),
      feature: slug(props.feature),
      method: slug(props.method),
      ...(isNew ? { newSession: true } : {}),
    });
    listen();
    if (queue.length >= 20) flushAnalytics();
    else timer ??= setTimeout(flushAnalytics, 500);
  } catch {
    /* analytics must never break the page */
  }
}

/** Pageview with path, referrer domain and UTM tags (path only — no query string or hash). */
export function trackPageview(pathname: string) {
  let ref: string | undefined;
  try {
    if (document.referrer) {
      const host = new URL(document.referrer).hostname;
      if (host && host !== location.hostname) ref = host.replace(/^www\./, "").slice(0, 100);
    }
  } catch {
    /* ignore malformed referrers */
  }
  const q = new URLSearchParams(location.search);
  const utm = { source: short(q.get("utm_source")), medium: short(q.get("utm_medium")), campaign: short(q.get("utm_campaign")) };
  const path = (pathname.split(/[?#]/)[0] || "/").replace(/[^\w\-./~%@]/g, "").slice(0, 160) || "/";
  track("pageview", { path, ref, utm: utm.source || utm.medium || utm.campaign ? utm : undefined });
}
