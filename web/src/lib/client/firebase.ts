"use client";
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};

export const firebaseConfigured = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
/** Social sign-in switched on in Firebase, e.g. "google,apple". Buttons for anything not listed stay hidden. */
const social = (process.env.NEXT_PUBLIC_SOCIAL_SIGN_IN ?? "").split(",").map((s) => s.trim());
export const googleSignIn = social.includes("google");
export const appleSignIn = social.includes("apple");
/** Local testing only — see SNAPDEFT_DEV_AUTH in .env.example. */
export const devAuthEnabled = process.env.NEXT_PUBLIC_SNAPDEFT_DEV_AUTH === "1";

let app: FirebaseApp | null = null;
export function firebaseApp(): FirebaseApp | null {
  if (!firebaseConfigured) return null;
  if (!app) app = getApps().length ? getApp() : initializeApp(config);
  return app;
}

export function firebaseAuth(): Auth | null {
  const a = firebaseApp();
  return a ? getAuth(a) : null;
}
