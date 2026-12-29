"use client";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { api, ApiClientError } from "./api";

type TokenGetter = (force?: boolean) => Promise<string | null>;
export interface PasskeyInfo { id: string; name: string; createdAt: string; lastUsedAt: string | null; backedUp: boolean }

export const passkeysSupported = () => typeof window !== "undefined" && browserSupportsWebAuthn();

const cancelled = (e: unknown) => (e as Error)?.name === "NotAllowedError" || (e as Error)?.name === "AbortError";

/** Tells the device to stop offering a passkey whose account is gone (newer browsers only). */
async function forgetOnDevice(rpId: string | undefined, credentialId: string) {
  const P = window.PublicKeyCredential as unknown as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> };
  await P.signalUnknownCredential?.({ rpId: rpId ?? location.hostname, credentialId }).catch(() => undefined);
}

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
  try {
    return await api("/api/v1/passkeys/login/verify", { body: { challengeId, response } });
  } catch (e) {
    if (e instanceof ApiClientError && e.code === "not_found") await forgetOnDevice(options.rpId, response.id);
    throw e;
  }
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
