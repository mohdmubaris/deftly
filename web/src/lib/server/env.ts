import "server-only";

const isProd = process.env.NODE_ENV === "production";

export const env = {
  isProd,
  /** Comma-separated emails with permanent admin access. */
  superAdmins: (process.env.SUPER_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  /** Local testing only: email + password accounts kept in .dev-data. Never active in production. */
  devAuth: !isProd && process.env.SNAPDEFT_DEV_AUTH === "1",
  encryptionKey: process.env.SNAPDEFT_ENCRYPTION_KEY ?? "",
  firebase: {
    serviceAccountB64: process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 ?? "",
    projectId: process.env.FIREBASE_PROJECT_ID ?? "",
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? "",
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"), // env files store the PEM with literal "\n"
  },
};

/** On Google Cloud Run the service's own identity is used, so no key file is stored there. */
export const onCloudRun = Boolean(process.env.K_SERVICE);

export const hasFirebaseAdminCredentials = () =>
  Boolean(onCloudRun || env.firebase.serviceAccountB64 || (env.firebase.projectId && env.firebase.clientEmail && env.firebase.privateKey));
