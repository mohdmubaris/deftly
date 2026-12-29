import { requireUser } from "@/lib/server/auth";
import { lookupBarcode } from "@/lib/server/barcode";
import { ApiError, parseWith, route } from "@/lib/server/http";
import { allow } from "@/lib/server/rate-limit";
import { configuredProviders } from "@/lib/server/integrations";
import { consumeAiQuota, type Refund } from "@/lib/server/quota";
import { requireFeature } from "@/lib/server/settings";
import { barcodeQuerySchema } from "@/lib/validation";

export const GET = route(async (req) => {
  const user = await requireUser(req, { checkRevoked: true }); // Secu28: disabled accounts stop at once (CWE-613)
  if (!allow(`barcode:${user.uid}`, 30, 60_000)) throw new ApiError("rate_limited", "Too many lookups. Wait a minute and try again.");
  const settings = await requireFeature("priceCheck", "qr");
  const { code } = parseWith(barcodeQuerySchema, { code: new URL(req.url).searchParams.get("code") ?? "" });
  // Free sources (Open Food Facts, UPCitemdb) don't count; a paid price provider does — check before calling it.
  // Someone who can't cover it still gets the product and the free offers.
  let refund: Refund | null = null;
  if ((await configuredProviders()).has("serpapi")) {
    refund = await consumeAiQuota(user, settings, settings.ai.credits.priceCheck).catch((e) => {
      if (e instanceof ApiError && e.code === "rate_limited") return null;
      throw e;
    });
  }
  const { usedPaidProvider: _paid, ...body } = await lookupBarcode(code, settings.ai.priceCountry, refund !== null).catch(async (e) => {
    await refund?.().catch(() => {});
    throw e;
  });
  void _paid;
  return Response.json(body);
});
