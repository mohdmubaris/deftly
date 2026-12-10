import { connection } from "next/server";
import { route } from "@/lib/server/http";
import { getPublicConfig } from "@/lib/server/settings";

export const GET = route(async () => {
  await connection();
  const config = await getPublicConfig();
  return Response.json(config, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
});
