import { requireUser } from "@/lib/server/auth";
import { lookupBarcode } from "@/lib/server/barcode";
import { parseWith, route } from "@/lib/server/http";
import { configuredProviders } from "@/lib/server/integrations";
import { consumeAiQuota } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { barcodeQuerySchema } from "@/lib/validation";

export const GET = route(async (req) => {
  const user = await requireUser(req);
  const settings = await requireFeature("priceCheck", "qr");
  const { code } = parseWith(barcodeQuerySchema, { code: new URL(req.url).searchParams.get("code") ?? "" });
  // Free sources (Open Food Facts, UPCitemdb) don't count; a paid price provider does — check before calling it.
  if ((await configuredProviders()).has("serpapi")) await consumeAiQuota(user, settings);
  const { usedPaidProvider: _paid, ...body } = await lookupBarcode(code, settings.ai.priceCountry);
  void _paid;
  return Response.json(body);
});
