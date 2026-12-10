import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/tools", "/download", "/privacy", "/terms", "/account/delete", ...TOOLS.map((t) => `/tools/${t.slug}`)];
  return pages.map((p) => ({ url: `${site.url}${p}`, changeFrequency: "weekly", priority: p === "" ? 1 : p.startsWith("/tools") ? 0.8 : 0.5 }));
}
