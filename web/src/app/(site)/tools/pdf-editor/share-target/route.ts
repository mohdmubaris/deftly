/**
 * Fallback for the PWA share target. Normally the service worker (public/pdf-share-sw.js) answers this
 * POST on the device and nothing reaches us. If it isn't installed yet, we do NOT read the request body —
 * the shared file is discarded unread — and send the person back to the tool to open it there.
 */
const back = (q: string) => new Response(null, { status: 303, headers: { Location: `/tools/pdf-editor${q}`, "Cache-Control": "no-store" } });

export function POST() {
  return back("?shared=unavailable");
}

export function GET() {
  return back("");
}
