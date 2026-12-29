import type { PublicReceipt, ReceiptRecord } from "@/lib/receipt";
import { requireUser } from "@/lib/server/auth";
import { ApiError, route } from "@/lib/server/http";
import { getStore } from "@/lib/server/store";

const publicView = (rec: ReceiptRecord): PublicReceipt => {
  const { uid, ...rest } = rec;
  void uid;
  return rest;
};

/** The signed-in user's payment receipts, newest first; ?id= returns one of them. */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const receipts = (await getStore().listReceipts(user.uid)).map(publicView);
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ receipts });
  // Looked up among the caller's own receipts, so someone else's number is simply "not found".
  const receipt = receipts.find((r) => r.id === id);
  if (!receipt) throw new ApiError("not_found", "That receipt isn't on this account.");
  return Response.json({ receipt });
});
