import { LEGAL_PAGES, legal, licenseFull } from "@/lib/legal";
import { HOW_TO_GUIDES } from "@/lib/seo/how-to";
import { USE_CASES } from "@/lib/seo/use-cases";
import { site } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

/** Plain-text summary of the site for AI search assistants (llmstxt.org). */
export function GET() {
  const list = (rows: (readonly [string, string, string?])[]) => rows.map(([label, href, note]) => `- [${label}](${site.url}${href})${note ? `: ${note}` : ""}`).join("\n");
  const text = `# ${site.name}

> ${site.description}

Tools that run on the device are free, with no account and no watermark. AI features use credits; some are free every day. Operated by ${legal.businessName}, ${legal.location}, ${licenseFull}.

## Boards
[Boards](${site.url}/boards): a drag-and-drop board for notes, photos, files, links, tables and to-do lists, with a space for each client. Free with an account. Saved on the device and, if connected, in the person's own Google Drive. Boards can be shared by email or link and edited together live. Tasks and cards can have reminders, folders, tags, attachments and small notes. AI can rebuild a board from a screenshot or an export of Notion, Trello and other apps.

## Tools
${list(TOOLS.map((t) => [t.name, `/tools/${t.slug}`, t.short]))}

## Guides
${list(HOW_TO_GUIDES.map((g) => [g.h1, `/how-to/${g.slug}`]))}

## Who it's for
${list(USE_CASES.map((u) => [u.name, `/for/${u.slug}`, u.h1]))}

## Prices and policies
${list([["Pricing", "/pricing"], ...LEGAL_PAGES.map((p) => [p.label, p.href] as const)])}
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
