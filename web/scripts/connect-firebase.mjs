// Connects this computer's site to Firebase: npm run connect:firebase [path-to-key.json]
// Without a path it takes the newest snapdeft-app key in Downloads. The key is checked against
// Firebase first, then saved only in .env.local (never committed). No secret is printed.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const PROJECT = "snapdeft-app";
const ENV_FILE = process.env.CONNECT_ENV_FILE ?? ".env.local";
const stop = (m) => { console.error(m); process.exit(1); };

function newestKey() {
  const dir = join(homedir(), "Downloads");
  const hits = readdirSync(dir).filter((f) => f.startsWith(`${PROJECT}-`) && f.endsWith(".json")).map((f) => join(dir, f));
  return hits.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

const file = process.argv[2] ?? newestKey();
if (!file || !existsSync(file)) stop(`No Firebase key found. In Firebase, open Project settings > Service accounts, choose "Generate new private key" and leave the file in Downloads.`);
let key;
try { key = JSON.parse(readFileSync(file, "utf8")); } catch { stop("That file isn't a Firebase key."); }
if (key.type !== "service_account" || !key.private_key || !key.client_email) stop("That file isn't a Firebase key.");
if (key.project_id !== PROJECT) stop(`That key is for "${key.project_id}", not "${PROJECT}".`);

// Check that the key works before saving anything.
try {
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  const { getFirestore } = await import("firebase-admin/firestore");
  const app = initializeApp({ credential: cert(key) });
  await Promise.all([getAuth(app).listUsers(1), getFirestore(app).collection("config").limit(1).get()]);
} catch (e) {
  stop(`Firebase didn't accept the key: ${e.code ?? "error"}`);
}
console.log("Key accepted: accounts and database are reachable.");

const out = execSync(`firebase apps:list WEB --project ${PROJECT} --json`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const appId = out.match(/1:\d+:web:[a-z0-9]+/)?.[0] ?? stop("The project has no web app.");
let sdk = "";
try { sdk = execSync(`firebase apps:sdkconfig WEB ${appId} --project ${PROJECT}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { sdk = String(e.stdout ?? ""); }
const pick = (k) => sdk.match(new RegExp(`"?${k}"?:\\s*"([^"]+)"`))?.[1] ?? stop(`Firebase didn't return ${k}.`);

const values = {
  SNAPDEFT_DEV_AUTH: "0",
  NEXT_PUBLIC_SNAPDEFT_DEV_AUTH: "0",
  NEXT_PUBLIC_FIREBASE_API_KEY: pick("apiKey"),
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: pick("authDomain"),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: PROJECT,
  NEXT_PUBLIC_FIREBASE_APP_ID: appId,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: pick("messagingSenderId"),
  FIREBASE_SERVICE_ACCOUNT_BASE64: Buffer.from(JSON.stringify(key)).toString("base64"),
};
let env = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
if (!/^SNAPDEFT_ENCRYPTION_KEY=\S+/m.test(env)) values.SNAPDEFT_ENCRYPTION_KEY = randomBytes(32).toString("base64");
for (const [k, v] of Object.entries(values)) {
  const line = `${k}=${v}`;
  const re = new RegExp(`^${k}=.*$`, "m");
  env = re.test(env) ? env.replace(re, () => line) : `${env.replace(/\s*$/, "")}\n${line}\n`;
}
writeFileSync(ENV_FILE, env.replace(/^\n+/, ""));
console.log(`Saved to ${ENV_FILE}. The site now uses Firebase sign-in. You can delete the downloaded key file.`);
