"use client";
import { Bell, BellRing, ListTodo, Megaphone } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Todo } from "@/components/tools/notes/notes-model";
import { notifyState, requestNotify, type NotifyState } from "@/components/tools/notes/notify";
import { api } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { haptic } from "@/lib/client/haptics";
import { loadAll, onNotesChange } from "@/lib/client/notes-db";
import { cn } from "@/lib/utils/cn";
import { useDismiss } from "./use-dismiss";

interface Item {
  id: string;
  title: string;
  body: string;
  at: number;
  href: string | null;
  kind: "news" | "reminder";
}

const SEEN_KEY = "snapdeft.notifications.seen";
const WEEK = 7 * 86_400_000;
const REFRESH_MS = 5 * 60_000;

const ago = (at: number) => {
  const min = Math.max(0, Math.round((Date.now() - at) / 60_000));
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (min < 60) return rtf.format(-min, "minute");
  if (min < 1440) return rtf.format(-Math.round(min / 60), "hour");
  return rtf.format(-Math.round(min / 1440), "day");
};

/** To-do reminders that went off in the last week and aren't done. They live in this browser only. */
const rung = (todos: Todo[]): Item[] =>
  todos
    .filter((t) => !t.done && t.remindedAt && Date.now() - t.remindedAt < WEEK)
    .map((t) => ({ id: t.id, title: t.title, body: "To-do reminder", at: t.remindedAt!, href: "/tools/notes?view=today", kind: "reminder" }));

/** Signed-in people only. The server also limits the list to messages sent after they joined. */
export function NotificationBell() {
  const { user } = useAuth();
  return user ? <BellMenu key={user.uid} uid={user.uid} /> : null;
}

function BellMenu({ uid }: { uid: string }) {
  const { getToken } = useAuth();
  const seenKey = `${SEEN_KEY}.${uid}`;
  const [open, setOpen] = useState(false);
  const [news, setNews] = useState<Item[]>([]);
  const [reminders, setReminders] = useState<Item[]>([]);
  const [seen, setSeen] = useState(Infinity);
  const [notify, setNotify] = useState<NotifyState>("unsupported");
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, ref, close);

  const loadNews = useCallback(() => {
    api<{ notifications: { id: string; title: string; body: string; at: string; href: string | null }[] }>("/api/v1/notifications", { token: getToken })
      .then((r) => setNews(r.notifications.map((n) => ({ ...n, at: Date.parse(n.at), kind: "news" }))))
      .catch(() => undefined);
  }, [getToken]);
  const loadReminders = useCallback(() => {
    loadAll()
      .then((d) => setReminders(rung(d.todos)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only value, read after mount
    setSeen(Number(localStorage.getItem(seenKey)) || 0);
    loadNews();
    const id = window.setInterval(() => document.visibilityState === "visible" && loadNews(), REFRESH_MS);
    const off = onNotesChange(loadReminders);
    return () => {
      window.clearInterval(id);
      off();
    };
  }, [loadNews, loadReminders, seenKey]);

  const items = [...news, ...reminders].sort((a, b) => b.at - a.at).slice(0, 20);
  const unread = items.filter((i) => i.at > seen).length;

  const toggle = () => {
    haptic("tick");
    if (open) return close();
    setNotify(notifyState());
    loadNews();
    loadReminders();
    setOpen(true);
  };
  // Opening the list counts as reading it.
  const newest = items[0]?.at ?? 0;
  useEffect(() => {
    if (!open || newest <= seen) return;
    localStorage.setItem(seenKey, String(newest));
    const t = window.setTimeout(() => setSeen(newest), 1500);
    return () => {
      window.clearTimeout(t);
      setSeen(newest); // closed early: still read
    };
  }, [open, newest, seen, seenKey]);

  return (
    <div ref={ref} className="sm:relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        aria-expanded={open}
        data-testid="notification-bell"
        className="relative grid h-10 w-10 place-items-center rounded-[14px] text-ink-2 transition-colors hover:text-ink sm:h-8 sm:w-8 sm:rounded-[12px]"
      >
        <Bell className="h-[18px] w-[18px] sm:h-4 sm:w-4" strokeWidth={1.6} />
        {unread > 0 && (
          <span data-testid="notification-count" className="absolute end-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-accent-ink sm:-end-1 sm:-top-1">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="region" aria-label="Notifications" data-testid="notification-panel" className="glass absolute inset-x-0 top-full z-50 mt-2 animate-rise rounded-[24px] p-2 sm:inset-x-auto sm:end-0 sm:w-[360px]">
          <p className="px-3 pb-2 pt-2 text-[15px] font-medium text-ink">Notifications</p>
          {items.length === 0 ? (
            <div className="px-6 pb-7 pt-4 text-center">
              <Bell className="mx-auto h-6 w-6 text-ink-3" strokeWidth={1.5} />
              <p className="mt-2 text-sm font-medium text-ink">You&apos;re all caught up</p>
              <p className="mt-0.5 text-sm text-ink-2">News from Snapdeft and your to-do reminders appear here</p>
            </div>
          ) : (
            <ul className="slim-scroll max-h-[50vh] overflow-y-auto overscroll-contain">
              {items.map((i) => {
                const Icon = i.kind === "news" ? Megaphone : ListTodo;
                const body = (
                  <>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] bg-surface-2 text-accent">
                      <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium text-ink">{i.title}</span>
                      <span className="block break-words text-sm text-ink-2">{i.body}</span>
                      <span className="mt-0.5 block text-xs text-ink-3">{ago(i.at)}</span>
                    </span>
                    {i.at > seen && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="New" />}
                  </>
                );
                const row = "flex items-start gap-3 rounded-[16px] p-2.5 text-start";
                return (
                  <li key={`${i.kind}-${i.id}`}>
                    {i.href ? (
                      <Link href={i.href} onClick={close} className={cn(row, "transition-colors hover:bg-surface-2")}>
                        {body}
                      </Link>
                    ) : (
                      <div className={row}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {notify === "default" && (
            <div className="mt-1 flex items-center gap-3 border-t border-line px-2.5 pb-1.5 pt-3">
              <BellRing className="h-[18px] w-[18px] shrink-0 text-ink-2" strokeWidth={1.6} />
              <p className="flex-1 text-sm text-ink-2">Get to-do reminders as alerts while Snapdeft is open</p>
              <Button size="sm" variant="secondary" onClick={() => void requestNotify().then(setNotify)}>
                Turn on
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
