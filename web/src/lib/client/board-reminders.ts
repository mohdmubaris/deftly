"use client";
import { remindersOf, type Reminder } from "@/lib/boards/reminders";
import type { Board } from "@/lib/boards/model";
import { api } from "./api";

type Token = () => Promise<string | null>;
const EVENT = "snapdeft:board-reminders";
const tell = (list: Reminder[]) => window.dispatchEvent(new CustomEvent(EVENT, { detail: list }));
export function onReminders(cb: (list: Reminder[]) => void): () => void {
  const on = (e: Event) => cb((e as CustomEvent<Reminder[]>).detail);
  window.addEventListener(EVENT, on);
  return () => window.removeEventListener(EVENT, on);
}
export const fetchReminders = async (token: Token) => (await api<{ reminders: Reminder[] }>("/api/v1/reminders", { token })).reminders;

const key = (uid: string) => `snapdeft.reminders.sent.${uid}`;
const read = (uid: string): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(key(uid)) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
};
/** Sends reminders that changed on this device, so the person's other devices ring too. */
export async function sendReminders(uid: string, boards: Board[], token: Token): Promise<void> {
  const sent = read(uid);
  const changed = boards.map(remindersOf).filter((r) => (r.items.length || sent[r.board] ? JSON.stringify([r.items, r.items.length ? r.name : ""]) !== (sent[r.board] ?? "") : false));
  for (let i = 0; i < changed.length; i += 50) {
    const part = changed.slice(i, i + 50);
    const { reminders } = await api<{ reminders: Reminder[] }>("/api/v1/reminders", { method: "PUT", body: { boards: part }, token });
    const now = read(uid);
    for (const r of part) {
      if (r.items.length) now[r.board] = JSON.stringify([r.items, r.name]);
      else delete now[r.board];
    }
    localStorage.setItem(key(uid), JSON.stringify(now));
    tell(reminders);
  }
}
