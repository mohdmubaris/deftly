import "server-only";
import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { env, hasFirebaseAdminCredentials, onCloudRun } from "./env";

let app: App | null | undefined;

/** Returns the Firebase Admin app, or null when credentials are not configured. */
export function adminApp(): App | null {
  if (app !== undefined) return app;
  if (!hasFirebaseAdminCredentials()) return (app = null);
  const existing = getApps()[0];
  if (existing) return (app = existing);
  if (onCloudRun && !env.firebase.serviceAccountB64 && !env.firebase.privateKey) {
    return (app = initializeApp({ credential: applicationDefault(), projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID }));
  }
  const credentials = env.firebase.serviceAccountB64
    ? JSON.parse(Buffer.from(env.firebase.serviceAccountB64, "base64").toString("utf8"))
    : { projectId: env.firebase.projectId, clientEmail: env.firebase.clientEmail, privateKey: env.firebase.privateKey };
  return (app = initializeApp({ credential: cert(credentials) }));
}
