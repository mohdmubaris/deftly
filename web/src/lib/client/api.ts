"use client";
import { track } from "./analytics";

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

type TokenGetter = (force?: boolean) => Promise<string | null>;

/** Calls the Snapdeft API with the user's Firebase ID token and the documented error envelope. */
export async function api<T = unknown>(
  path: string,
  opts: { method?: string; body?: unknown; form?: FormData; token?: TokenGetter; signal?: AbortSignal; raw?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  const token = opts.token ? await opts.token() : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(path, { method: opts.method ?? (body ? "POST" : "GET"), headers, body, signal: opts.signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiClientError(0, "network", "You appear to be offline. Check your connection and try again.");
  }
  if (!res.ok) {
    let code = "error";
    let message = `Request failed (${res.status}).`;
    try {
      const j = (await res.json()) as { error?: { code?: string; message?: string } };
      code = j.error?.code ?? code;
      message = j.error?.message ?? message;
    } catch {
      /* non-JSON error */
    }
    throw new ApiClientError(res.status, code, message);
  }
  if (path.startsWith("/api/v1/ai/")) track("ai_use", { feature: path.slice(11).split(/[/?]/)[0] }); // anonymous count
  if (opts.raw) return res as unknown as T;
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("application/json") ? res.json() : res.blob()) as Promise<T>;
}
