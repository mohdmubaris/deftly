"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { authErrorMessage, useAuth } from "@/lib/client/auth";
import type { BoardsDb } from "@/lib/client/boards-db";
import { DriveError, DriveSync } from "@/lib/client/boards-drive";

export type DriveState = "off" | "paused" | "connecting" | "syncing" | "on" | "error";
const flag = (uid: string) => `snapdeft.boards.drive.${uid}`;

/** Keeps boards in step with the person's Google Drive while the page is open. */
export function useDrive(db: BoardsDb, allowed: boolean) {
  const { connectDrive, configured } = useAuth();
  const [drive, setDrive] = useState<DriveSync | null>(null);
  const [state, setState] = useState<DriveState>("off");
  const [message, setMessage] = useState("");
  const wait = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read from this browser
    if (localStorage.getItem(flag(db.uid))) setState("paused");
  }, [db]);

  const run = useCallback(async (d: DriveSync) => {
    setState("syncing");
    try {
      await d.sync();
      setState("on");
      setMessage("");
      return true;
    } catch (e) {
      const again = e instanceof DriveError && e.status === 401;
      if (again) setDrive(null);
      setState(again ? "paused" : "error");
      setMessage(e instanceof DriveError ? e.message : "Couldn't reach Google Drive. Your boards are safe on this device.");
      return false;
    }
  }, []);

  const connect = useCallback(async () => {
    const before = state;
    setState("connecting");
    try {
      const d = new DriveSync(db, await connectDrive());
      setDrive(d);
      if (await run(d)) {
        localStorage.setItem(flag(db.uid), "1");
        toast("Your boards are in your Google Drive", { description: "Look for the folder called Snapdeft Boards." });
      }
    } catch (e) {
      setState(before === "connecting" ? "off" : before);
      toast.error(authErrorMessage(e));
    }
  }, [connectDrive, db, run, state]);
  const disconnect = useCallback(() => {
    localStorage.removeItem(flag(db.uid));
    setDrive(null);
    setState("off");
    toast("Google Drive disconnected", { description: "Everything already saved stays in your Drive and on this device." });
  }, [db]);
  /** Sends changes a few seconds after the last edit. */
  const changed = useCallback(() => {
    if (!drive) return;
    window.clearTimeout(wait.current);
    wait.current = window.setTimeout(() => void run(drive), 4000);
  }, [drive, run]);
  useEffect(() => {
    if (!drive) return;
    const t = window.setInterval(() => document.visibilityState === "visible" && void run(drive), 60_000);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(wait.current);
    };
  }, [drive, run]);

  return { available: configured && allowed, drive, state, message, connect, disconnect, changed, syncNow: () => (drive ? void run(drive) : void connect()) };
}
