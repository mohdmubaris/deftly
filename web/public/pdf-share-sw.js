/*
 * Snapdeft PDF Studio — share target worker. Scope: /tools/pdf-editor only.
 * When another app shares a file to Snapdeft, the browser POSTs it to /tools/pdf-editor/share-target.
 * This worker answers that request itself: the files go into this browser's Cache Storage and the
 * page reads (and deletes) them. Shared files are never sent to Snapdeft's servers.
 * Every other request passes straight through to the network.
 */
const CACHE = "snapdeft-shared-files";
const ACTION = "/tools/pdf-editor/share-target";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "POST" || url.origin !== self.location.origin || url.pathname !== ACTION) return;
  event.respondWith(
    (async () => {
      try {
        const form = await event.request.formData();
        const files = form.getAll("files").filter((f) => typeof f === "object" && f && "arrayBuffer" in f);
        const cache = await caches.open(CACHE);
        for (const old of await cache.keys()) await cache.delete(old);
        let i = 0;
        for (const f of files.slice(0, 20)) {
          await cache.put(
            new Request(`/__snapdeft_shared/${Date.now()}-${i++}`),
            new Response(f, { headers: { "Content-Type": f.type || "application/octet-stream", "X-File-Name": encodeURIComponent(f.name || "shared-file") } }),
          );
        }
        return Response.redirect("/tools/pdf-editor?shared=1", 303);
      } catch {
        return Response.redirect("/tools/pdf-editor?shared=unavailable", 303);
      }
    })(),
  );
});
