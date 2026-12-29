import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: site.name,
    description: site.description,
    start_url: "/",
    display: "standalone",
    background_color: "#141312",
    theme_color: "#141312",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    // PDF Studio: "Open with Snapdeft" from the file manager, and "Share to Snapdeft" from other apps.
    // Shared files are caught on the device by public/pdf-share-sw.js — they never reach the server.
    file_handlers: [
      {
        action: "/tools/pdf-editor",
        accept: {
          "application/pdf": [".pdf"],
          "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif", ".heic", ".heif"],
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
          "text/plain": [".txt"],
          "text/markdown": [".md", ".markdown"],
        },
      },
    ],
    launch_handler: { client_mode: ["navigate-existing", "auto"] },
    share_target: {
      action: "/tools/pdf-editor/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        files: [{ name: "files", accept: ["application/pdf", ".pdf", "image/*", ".docx", "text/plain", ".txt", ".md"] }],
      },
    },
  };
}
