import { POSTS } from "@/content/blog";
import { legal } from "@/lib/legal";
import { site } from "@/lib/site";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** RSS feed of the blog. */
export function GET() {
  const items = [...POSTS]
    .sort((a, b) => b.published.localeCompare(a.published))
    .map((p) => `<item><title>${esc(p.title)}</title><link>${site.url}/blog/${p.slug}</link><guid>${site.url}/blog/${p.slug}</guid><pubDate>${new Date(p.published).toUTCString()}</pubDate><description>${esc(p.description)}</description></item>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${site.name} blog</title><link>${site.url}/blog</link><atom:link href="${site.url}/feed.xml" rel="self" type="application/rss+xml"/><description>${esc(site.description)}</description><language>en</language><copyright>© ${legal.copyrightYear} ${legal.businessName}</copyright>${items.join("")}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
