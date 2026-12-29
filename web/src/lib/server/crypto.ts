import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "./env";

/**
 * AES-256-GCM for API keys entered in the admin dashboard.
 * SNAPDEFT_ENCRYPTION_KEY must be 32 random bytes, base64-encoded (`openssl rand -base64 32`).
 */
function key(): Buffer {
  if (env.encryptionKey) {
    const k = Buffer.from(env.encryptionKey, "base64");
    if (k.length !== 32) throw new Error("SNAPDEFT_ENCRYPTION_KEY must decode to exactly 32 bytes");
    return k;
  }
  if (env.isProd) throw new Error("SNAPDEFT_ENCRYPTION_KEY is required in production");
  return createHash("sha256").update("snapdeft-local-development-key").digest();
}

export interface Sealed {
  v: 1;
  iv: string;
  tag: string;
  data: string;
}

export function seal(plaintext: string, k: Buffer = key()): Sealed {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return { v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

export function open(sealed: Sealed, k: Buffer = key()): string {
  const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(sealed.iv, "base64"), { authTagLength: 16 });
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(sealed.data, "base64")), decipher.final()]).toString("utf8");
}

export const mask = (secret: string) => (secret.length <= 4 ? "••••" : `••••${secret.slice(-4)}`);
