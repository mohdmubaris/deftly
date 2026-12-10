import "server-only";
import { getFirestore } from "firebase-admin/firestore";
import { env } from "../env";
import { adminApp } from "../firebase-admin";
import { ApiError } from "../http";
import { FirestoreStore } from "./firestore";
import { memoryStore } from "./memory";
import type { Store } from "./types";

let cached: Store | undefined;

/** Firestore when Firebase Admin is configured; in-memory store for local development. */
export function getStore(): Store {
  if (cached) return cached;
  const app = adminApp();
  if (app) return (cached = new FirestoreStore(getFirestore(app)));
  if (env.isProd) {
    throw new ApiError("backend_not_configured", "The server isn't connected to Firebase yet. Add FIREBASE_* credentials.");
  }
  return (cached = memoryStore());
}

/** Like getStore() but never throws — for read paths that can fall back to defaults. */
export function tryGetStore(): Store | null {
  try {
    return getStore();
  } catch {
    return null;
  }
}

export type * from "./types";
