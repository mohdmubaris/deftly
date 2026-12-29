import { z } from "zod";
import { devChangePassword, devSessionEmail, devSignIn, devSignOut, devSignUp } from "@/lib/server/dev-accounts";
import { env } from "@/lib/server/env";
import { ApiError, parseWith, readJson, route } from "@/lib/server/http";
import { allow, clientIp } from "@/lib/server/rate-limit";

/** Local-development email + password sign-in. 404 unless SNAPDEFT_DEV_AUTH=1 outside production. */
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("sign-in"), email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(1).max(200) }),
  z.object({ action: z.literal("sign-up"), email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(8).max(200), name: z.string().trim().max(80).optional() }),
  z.object({ action: z.literal("change-password"), current: z.string().min(1).max(200), next: z.string().min(8).max(200) }),
  z.object({ action: z.literal("sign-out") }),
]);

const bearer = (req: Request) => /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim() ?? "";

export const POST = route(async (req: Request) => {
  if (!env.devAuth) throw new ApiError("not_found", "Not found.");
  if (!allow(`dev-auth:${clientIp(req)}`, 10, 60_000)) throw new ApiError("rate_limited", "Too many attempts. Wait a minute and try again.");
  const body = parseWith(Body, await readJson(req));

  if (body.action === "sign-out") {
    devSignOut(bearer(req));
    return Response.json({ ok: true });
  }
  if (body.action === "change-password") {
    const email = devSessionEmail(bearer(req));
    if (!email) throw new ApiError("unauthorized", "Sign in again.");
    if (!devChangePassword(email, body.current, body.next)) throw new ApiError("invalid_request", "Your current password is wrong.");
    return Response.json({ ok: true });
  }
  const r = body.action === "sign-up" ? devSignUp(body.email, body.password, body.name ?? "") : devSignIn(body.email, body.password);
  if (!r.ok) {
    throw new ApiError(
      r.reason === "exists" ? "invalid_request" : "unauthorized",
      r.reason === "exists" ? "An account with this email already exists. Sign in instead." : "Wrong email or password.",
    );
  }
  return Response.json({ token: r.token, email: r.email, name: r.name });
});
