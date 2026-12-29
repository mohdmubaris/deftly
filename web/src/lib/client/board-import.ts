"use client";
import { MAX_EXPORT_TEXT, type ImportRequest } from "@/lib/boards/import";

/** Makes a screenshot small enough to send, keeping its text sharp. */
export async function shotFrom(file: File): Promise<ImportRequest["images"][number]> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 2576 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.92, 0.8, 0.6]) {
      const data = c.toDataURL("image/jpeg", q).split(",")[1];
      if (data.length < 3_900_000) return { type: "image/jpeg", data };
    }
    throw new Error("big");
  } catch {
    throw new Error(`Couldn't read ${file.name || "that picture"}. Try a PNG or JPG screenshot.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const READABLE = /\.(md|markdown|csv|html?|txt|json)$/i;
export const isExport = (name: string) => READABLE.test(name) || /\.zip$/i.test(name);
/** Notion adds a long code to every name. */
const clean = (path: string) => path.split("/").map((p) => p.replace(/[ _-][0-9a-f]{32}(?=\.|_all|$)/i, "")).join("/").replace(/_all(?=\.csv$)/i, "").replace(/\.\w+$/, "");

/** The words of an export from another app. It is unpacked here; pictures and other files inside it are left out. */
export async function exportText(file: File): Promise<{ text: string; cut: boolean }> {
  if (file.size > 200 * 1024 * 1024) throw new Error("That export is too big. Export one page at a time.");
  const parts = /\.zip$/i.test(file.name) ? await unzip(new Uint8Array(await file.arrayBuffer())) : [{ path: file.name, text: await file.text() }];
  const names = new Set(parts.map((p) => p.path.toLowerCase()));
  const all = parts
    // Notion writes each database twice: the current view, and all of it
    .filter((p) => !/\.csv$/i.test(p.path) || !names.has(p.path.toLowerCase().replace(/\.csv$/, "_all.csv")))
    .sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path))
    .map((p) => `# ${clean(p.path)}\n${readable(p.path, p.text)}`.trim())
    .join("\n\n");
  if (!all.replace(/^#.*$/gm, "").trim()) throw new Error("There is nothing to read in that file. Export it as Markdown, CSV or HTML, or use a screenshot.");
  return { text: all.slice(0, MAX_EXPORT_TEXT), cut: all.length > MAX_EXPORT_TEXT };
}

async function unzip(data: Uint8Array, deep = 0): Promise<{ path: string; text: string }[]> {
  const { unzipSync, strFromU8 } = await import("fflate");
  let [n, size] = [0, 0];
  let files: Record<string, Uint8Array>;
  try {
    // Sizes are checked before unpacking, so a trick file can't fill the memory.
    files = unzipSync(data, {
      filter: (f) => {
        const nested = deep < 1 && /\.zip$/i.test(f.name);
        if (/(^|\/)(__MACOSX|\.)/.test(f.name) || !(READABLE.test(f.name) || nested) || n > 400) return false;
        if (f.originalSize > (nested ? 200e6 : 3e6) || size + f.originalSize > 220e6) return false;
        n++;
        size += f.originalSize;
        return true;
      },
    });
  } catch {
    throw new Error("Couldn't open that zip file. Download the export again and try once more.");
  }
  const out: { path: string; text: string }[] = [];
  for (const [path, d] of Object.entries(files)) {
    if (/\.zip$/i.test(path)) out.push(...(await unzip(d, deep + 1)));
    else out.push({ path, text: strFromU8(d) });
  }
  return out;
}

function readable(path: string, text: string): string {
  if (/\.html?$/i.test(path)) return fromHtml(text);
  if (/\.json$/i.test(path)) return fromTrello(text) ?? text;
  return text;
}
/** Read as inert text: nothing in the page runs or loads. */
function fromHtml(html: string): string {
  const d = new DOMParser().parseFromString(html, "text/html");
  d.querySelectorAll("script, style, head, svg").forEach((e) => e.remove());
  const walk = (n: Node): string => {
    if (n.nodeType === 3) return (n.textContent ?? "").replace(/\s+/g, " ");
    if (!(n instanceof Element)) return "";
    const t = n.tagName;
    if (t === "INPUT") return n.getAttribute("type") === "checkbox" ? (n.hasAttribute("checked") ? "[x] " : "[ ] ") : "";
    const inner = [...n.childNodes].map(walk).join("");
    if (n.classList.contains("checkbox-on")) return "[x] ";
    if (n.classList.contains("checkbox-off")) return "[ ] ";
    if (/^H[1-6]$/.test(t)) return `\n${"#".repeat(Number(t[1]) + 1)} ${inner.trim()}\n`;
    if (t === "LI") return `\n- ${inner.trim()}`;
    if (t === "TD" || t === "TH") return `${inner.trim()} | `;
    if (t === "A") return `${inner}${/^https?:/.test(n.getAttribute("href") ?? "") ? ` (${n.getAttribute("href")})` : ""}`;
    return /^(P|DIV|TR|UL|OL|TABLE|SECTION|ARTICLE|HEADER|BR|DETAILS|SUMMARY|FIGURE)$/.test(t) ? `\n${inner}\n` : inner;
  };
  return walk(d.body).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
/** A Trello board as lists and cards; null when the file is something else. */
function fromTrello(json: string): string | null {
  try {
    const b = JSON.parse(json) as { name?: string; lists?: { id: string; name: string; closed?: boolean }[]; cards?: { idList: string; name: string; desc?: string; closed?: boolean; due?: string; dueComplete?: boolean; labels?: { name: string; color?: string }[]; idChecklists?: string[] }[]; checklists?: { id: string; name: string; checkItems: { name: string; state: string }[] }[] };
    if (!Array.isArray(b.lists) || !Array.isArray(b.cards)) return null;
    const checks = new Map((b.checklists ?? []).map((c) => [c.id, c]));
    return [
      `Board: ${b.name ?? ""}`,
      ...b.lists.filter((l) => !l.closed).map((l) =>
        [
          `## List: ${l.name}`,
          ...b.cards!.filter((c) => c.idList === l.id && !c.closed).map((c) =>
            [`### Card: ${c.name}`, c.labels?.length && `Labels: ${c.labels.map((x) => `${x.name || "label"} (${x.color})`).join(", ")}`, c.due && `Due: ${c.due.slice(0, 10)}${c.dueComplete ? " (done)" : ""}`, c.desc, ...(c.idChecklists ?? []).flatMap((id) => checks.get(id)?.checkItems.map((i) => `- [${i.state === "complete" ? "x" : " "}] ${i.name}`) ?? [])].filter(Boolean).join("\n"),
          ),
        ].join("\n"),
      ),
    ].join("\n\n");
  } catch {
    return null;
  }
}
