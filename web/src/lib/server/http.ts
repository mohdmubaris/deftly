import "server-only";
import { unstable_rethrow } from "next/navigation";

export type ErrorCode =
  | "invalid_request"
  | "unauthorized"
  | "forbidden"
  | "tool_disabled"
  | "email_not_verified"
  | "not_found"
  | "payload_too_large"
  | "rate_limited"
  | "provider_error"
  | "provider_not_configured"
  | "maintenance"
  | "backend_not_configured"
  | "internal";

const STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  unauthorized: 401,
  forbidden: 403,
  tool_disabled: 403,
  email_not_verified: 403,
  not_found: 404,
  payload_too_large: 413,
  rate_limited: 429,
  provider_error: 502,
  provider_not_configured: 503,
  maintenance: 503,
  backend_not_configured: 503,
  internal: 500,
};

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public headers: Record<string, string> = {},
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

export function errorResponse(err: unknown): Response {
  if (err instanceof ApiError) {
    return Response.json({ error: { code: err.code, message: err.message } }, { status: err.status, headers: err.headers });
  }
  unstable_rethrow(err); // Next.js control-flow signals (prerender bail-outs) are not errors
  console.error("[deftly] unhandled API error", err);
  return Response.json({ error: { code: "internal", message: "Something went wrong. Please try again." } }, { status: 500 });
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route handler so every failure becomes the documented error envelope. */
export function route<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      const res = await fn(req, ctx);
      if (!res.headers.has("Cache-Control")) res.headers.set("Cache-Control", "no-store");
      return res;
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export async function readJson(req: Request, maxBytes = 2_000_000): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new ApiError("payload_too_large", "Request body is too large.");
  const text = await req.text();
  if (text.length > maxBytes) throw new ApiError("payload_too_large", "Request body is too large.");
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError("invalid_request", "Body must be valid JSON.");
  }
}

import type { ZodType } from "zod";
export function parseWith<T>(schema: ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    const issue = r.error.issues[0];
    const path = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    throw new ApiError("invalid_request", `${path}${issue?.message ?? "Invalid request"}`);
  }
  return r.data;
}
