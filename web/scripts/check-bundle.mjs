/**
 * Fails if anything secret reached the files browsers download. Run after `next build`:
 *   node scripts/check-bundle.mjs [build folder, default .next]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.argv[2] ?? process.env.SNAPDEFT_DIST_DIR ?? ".next", "static");
const PATTERNS = {
  "Stripe secret key": /\b[sr]k_(live|test)_[A-Za-z0-9]{16,}/,
  "Stripe webhook secret": /\bwhsec_[A-Za-z0-9+/=]{16,}/,
  "Anthropic key": /\bsk-ant-[A-Za-z0-9_-]{16,}/,
  "OpenAI key": /\bsk-(proj-)?[A-Za-z0-9_-]{32,}/,
  "Paddle API key": /\bpdl_(live|sdbx)_apikey_[A-Za-z0-9_]+/,
  "Private key": /-----BEGIN [A-Z ]*PRIVATE KEY-----\s*[A-Za-z0-9+/]/,
  "Service account": /"private_key_id"\s*:\s*"[a-f0-9]+/,
  "Server-only setting": /\b(STRIPE_SECRET\w*|STRIPE_WEBHOOK\w*|ANTHROPIC_API_KEY|OPENAI_API_KEY|DEEPGRAM_API_KEY|ELEVENLABS_API_KEY|REMOVE_?BG_API_KEY|PHOTOROOM_API_KEY|SERPAPI\w*KEY|FIREBASE_SERVICE_ACCOUNT\w*|FIREBASE_PRIVATE_KEY|SNAPDEFT_ENCRYPTION_KEY|SUPER_ADMIN_EMAILS)\b/,
};
const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => /\.(js|css|map|json|txt)$/.test(f));
if (!files.length) throw new Error(`No browser files found in ${dir}. Build first.`);
const found = [];
for (const f of files) {
  if (f.endsWith(".map")) found.push(`${f}: source map`);
  const text = readFileSync(join(dir, f), "utf8");
  for (const [name, re] of Object.entries(PATTERNS)) if (re.test(text)) found.push(`${f}: ${name}`);
}
if (found.length) {
  console.error("Secrets or server code in browser files:\n" + found.join("\n"));
  process.exit(1);
}
console.log(`Checked ${files.length} browser files: no secrets, no source maps.`);
