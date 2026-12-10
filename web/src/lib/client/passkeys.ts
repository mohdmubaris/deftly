"use client";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { api } from "./api";

type TokenGetter = (force?: boolean) => Promise<string | null>;
export interface PasskeyInfo { id: string; name: string; createdAt: string; lastUsedAt: string | null; backedUp: boolean }

export const passkeysSupported = () => typeof window !== "undefined" && browserSupportsWebAuthn();

const cancelled = (e: unknown) => (e as Error)?.name === "NotAllowedError" || (e as Error)?.name === "AbortError";

/** Runs the browser passkey prompt and returns what the server issued (custom token or dev session). */
export async function passkeyLogin(): Promise<{ customToken?: string; devToken?: string; email?: string } | null> {
  const { challengeId, options } = await api<{ challengeId: string; options: Parameters<typeof startAuthentication>[0]["optionsJSON"] }>("/api/v1/passkeys/login/options", { method: "POST" });
  let response;
  try {
    response = await startAuthentication({ optionsJSON: options });
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
  return api("/api/v1/passkeys/login/verify", { body: { challengeId, response } });
}

export async function addPasskey(token: TokenGetter, name?: string): Promise<boolean> {
  const options = await api<Parameters<typeof startRegistration>[0]["optionsJSON"]>("/api/v1/passkeys/register/options", { method: "POST", token });
  let response;
  try {
    response = await startRegistration({ optionsJSON: options });
  } catch (e) {
    if (cancelled(e)) return false;
    if ((e as Error)?.name === "InvalidStateError") throw new Error("This device already has a passkey for your account.");
    throw e;
  }
  await api("/api/v1/passkeys/register/verify", { body: { response, name }, token });
  return true;
}

export const listPasskeys = (token: TokenGetter) => api<{ passkeys: PasskeyInfo[] }>("/api/v1/passkeys", { token });
export const removePasskey = (token: TokenGetter, id: string) => api(`/api/v1/passkeys?id=${encodeURIComponent(id)}`, { method: "DELETE", token });
