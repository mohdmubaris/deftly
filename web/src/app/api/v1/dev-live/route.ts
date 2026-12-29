import { devSessionEmail } from "@/lib/server/dev-accounts";
import { env } from "@/lib/server/env";
import { ApiError, readJson, route } from "@/lib/server/http";

/**
 * Local testing only: stands in for the live database so shared boards can be tried without Firebase.
 * 404 on the live site. The real access rules are in firebase/database.rules.json; these are the same ones, shorter.
 */
type Node = { [k: string]: Node | string | number };
const g = globalThis as unknown as { __snapdeftLive?: Node };

const at = (path: string): Node | string | number | undefined => path.split("/").reduce<Node | string | number | undefined>((n, k) => (n && typeof n === "object" && Object.hasOwn(n, k) ? n[k] : undefined), (g.__snapdeftLive ??= {}));
function put(path: string, value: Node | string | number | null) {
  const keys = path.split("/");
  const last = keys.pop()!;
  let n = (g.__snapdeftLive ??= {});
  for (const k of keys) {
    if (!Object.hasOwn(n, k) || typeof n[k] !== "object") Object.defineProperty(n, k, { value: Object.create(null), writable: true, enumerable: true, configurable: true });
    n = n[k] as Node;
  }
  if (value === null) delete n[last];
  else Object.defineProperty(n, last, { value, writable: true, enumerable: true, configurable: true });
}

export const POST = route(async (req: Request) => {
  if (!env.devAuth) throw new ApiError("not_found", "Not found.");
  const email = devSessionEmail(/^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim() ?? "");
  if (!email) throw new ApiError("unauthorized", "Sign in again.");
  const uid = `dev:${email}`;
  const key = email.replaceAll(".", ",");
  const role = (b: string) => (at(`access/${b}/owner`) === uid ? "owner" : at(`access/${b}/people/${key}`) === "edit" || at(`access/${b}/link`) === "edit" ? "edit" : at(`access/${b}/people/${key}`) || at(`access/${b}/link`) ? "view" : null);
  const no = () => new ApiError("forbidden", "permission_denied");
  const body = (await readJson(req, 2_000_000)) as { path?: string; update?: Record<string, Node | string | number | null> };

  if (body.path) {
    const [top, b, sub, who] = body.path.split("/");
    const ok = top === "access" ? role(b) === "owner" || ["owner", "by", "link"].includes(sub) || (sub === "people" && who === key) : top === "invited" ? b === key : ["boards", "here"].includes(top) && role(b);
    if (!ok) throw no();
    return Response.json({ value: at(body.path) ?? null });
  }
  for (const [path, value] of Object.entries(body.update ?? {})) {
    const [top, b, sub] = path.split("/");
    const r = role(b);
    const ok =
      top === "access" ? r === "owner" || (!at(`access/${b}`) && (value as Node | null)?.owner === uid)
      : top === "boards" ? r === "owner" || (r === "edit" && sub)
      : top === "here" ? (r === "owner" && !sub) || sub?.startsWith(`${uid}~`)
      : top === "invited" ? role(sub) === "owner" || (body.update![`access/${sub}`] as Node | null | undefined)?.owner === uid || (value === null && b === key)
      : false;
    if (!ok) throw no();
  }
  for (const [path, value] of Object.entries(body.update ?? {})) put(path, value);
  return Response.json({ ok: true });
});
