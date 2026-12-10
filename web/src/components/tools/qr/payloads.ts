import { isValidGtin } from "@/lib/utils/barcode";
import { parseWifiPayload, type WifiConfig } from "@/lib/utils/wifi";

/* ───────────── Building payloads (Create tab) ───────────── */

export interface ContactInput {
  firstName: string;
  lastName: string;
  org?: string;
  title?: string;
  phone?: string;
  email?: string;
  url?: string;
  address?: string;
  note?: string;
}

/** vCard 3.0 text escaping: backslash, comma, semicolon and newlines. */
export function escapeVCard(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export function buildVCard(c: ContactInput): string {
  const first = c.firstName.trim();
  const last = c.lastName.trim();
  if (!first && !last && !c.org?.trim()) throw new Error("Add a name or company");
  const fn = [first, last].filter(Boolean).join(" ") || c.org!.trim();
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${escapeVCard(last)};${escapeVCard(first)};;;`, `FN:${escapeVCard(fn)}`];
  if (c.org?.trim()) lines.push(`ORG:${escapeVCard(c.org.trim())}`);
  if (c.title?.trim()) lines.push(`TITLE:${escapeVCard(c.title.trim())}`);
  if (c.phone?.trim()) lines.push(`TEL;TYPE=CELL:${escapeVCard(c.phone.trim())}`);
  if (c.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${escapeVCard(c.email.trim())}`);
  if (c.url?.trim()) lines.push(`URL:${escapeVCard(c.url.trim())}`);
  if (c.address?.trim()) lines.push(`ADR;TYPE=HOME:;;${escapeVCard(c.address.trim())};;;;`);
  if (c.note?.trim()) lines.push(`NOTE:${escapeVCard(c.note.trim())}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

/** Adds https:// when the user typed a bare domain. */
export function normalizeUrl(input: string): string {
  const v = input.trim();
  if (!v) throw new Error("Enter a link");
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
  return `https://${v}`;
}

export function buildEmail(to: string, subject = "", body = ""): string {
  if (!to.trim()) throw new Error("Enter an email address");
  const q = new URLSearchParams();
  if (subject) q.set("subject", subject);
  if (body) q.set("body", body);
  const qs = q.toString().replace(/\+/g, "%20");
  return `mailto:${to.trim()}${qs ? `?${qs}` : ""}`;
}

const cleanPhone = (p: string) => p.replace(/[^\d+*#]/g, "");

export function buildPhone(phone: string): string {
  const p = cleanPhone(phone);
  if (!p) throw new Error("Enter a phone number");
  return `tel:${p}`;
}

export function buildSms(phone: string, message = ""): string {
  const p = cleanPhone(phone);
  if (!p) throw new Error("Enter a phone number");
  return message ? `SMSTO:${p}:${message}` : `SMSTO:${p}`;
}

/* ───────────── Reading payloads (Scan / History) ───────────── */

export interface ParsedContact {
  name: string;
  org?: string;
  phones: string[];
  emails: string[];
  url?: string;
}

export type Parsed =
  | { kind: "url"; url: string; secure: boolean }
  | { kind: "wifi"; wifi: WifiConfig }
  | { kind: "contact"; contact: ParsedContact }
  | { kind: "email"; to: string; subject?: string; body?: string }
  | { kind: "phone"; number: string }
  | { kind: "sms"; number: string; message?: string }
  | { kind: "product"; code: string }
  | { kind: "text"; text: string };

export type ParsedKind = Parsed["kind"];

export const KIND_LABEL: Record<ParsedKind, string> = {
  url: "Link",
  wifi: "Wi-Fi",
  contact: "Contact",
  email: "Email",
  phone: "Phone",
  sms: "SMS",
  product: "Product",
  text: "Text",
};

function unescapeVCard(v: string) {
  return v.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
}

export function parseVCard(text: string): ParsedContact {
  // Unfold continuation lines first.
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const c: ParsedContact = { name: "", phones: [], emails: [] };
  let n = "";
  for (const line of lines) {
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).split(";")[0].toUpperCase();
    const val = line.slice(i + 1);
    if (key === "FN") c.name = unescapeVCard(val);
    else if (key === "N") n = val.split(";").slice(0, 2).reverse().map(unescapeVCard).filter(Boolean).join(" ");
    else if (key === "ORG") c.org = unescapeVCard(val.split(";")[0]);
    else if (key === "TEL") c.phones.push(unescapeVCard(val));
    else if (key === "EMAIL") c.emails.push(unescapeVCard(val));
    else if (key === "URL") c.url = unescapeVCard(val);
  }
  c.name ||= n || c.org || "Contact";
  return c;
}

function parseMeCard(text: string): ParsedContact {
  const c: ParsedContact = { name: "", phones: [], emails: [] };
  for (const part of text.slice(7).split(/(?<!\\);/)) {
    const i = part.indexOf(":");
    if (i < 0) continue;
    const key = part.slice(0, i).toUpperCase();
    const val = part.slice(i + 1).replace(/\\(.)/g, "$1");
    if (key === "N") c.name = val.split(",").reverse().join(" ").trim();
    else if (key === "TEL") c.phones.push(val);
    else if (key === "EMAIL") c.emails.push(val);
    else if (key === "URL") c.url = val;
    else if (key === "ORG") c.org = val;
  }
  c.name ||= c.org || "Contact";
  return c;
}

/** Works out what a scanned code contains so we can offer the right actions. */
export function parsePayload(raw: string): Parsed {
  const text = raw.trim();
  if (/^WIFI:/i.test(text)) {
    const wifi = parseWifiPayload(`WIFI:${text.slice(5)}`);
    if (wifi) return { kind: "wifi", wifi };
  }
  if (/^BEGIN:VCARD/i.test(text)) return { kind: "contact", contact: parseVCard(text) };
  if (/^MECARD:/i.test(text)) return { kind: "contact", contact: parseMeCard(text) };
  if (/^mailto:/i.test(text)) {
    const [addr, query = ""] = text.slice(7).split("?");
    const q = new URLSearchParams(query);
    return { kind: "email", to: decodeURIComponent(addr), subject: q.get("subject") ?? undefined, body: q.get("body") ?? undefined };
  }
  if (/^MATMSG:/i.test(text)) {
    const get = (k: string) => new RegExp(`${k}:([^;]*)`, "i").exec(text)?.[1];
    return { kind: "email", to: get("TO") ?? "", subject: get("SUB"), body: get("BODY") };
  }
  if (/^tel:/i.test(text)) return { kind: "phone", number: text.slice(4) };
  if (/^(SMSTO|SMS):/i.test(text)) {
    const rest = text.replace(/^(SMSTO|SMS):/i, "");
    const i = rest.indexOf(":");
    return i < 0 ? { kind: "sms", number: rest.split("?")[0] } : { kind: "sms", number: rest.slice(0, i), message: rest.slice(i + 1) || undefined };
  }
  if (/^https?:\/\/\S+$/i.test(text)) return { kind: "url", url: text, secure: /^https:/i.test(text) };
  if (/^www\.\S+\.\S+$/i.test(text)) return { kind: "url", url: `http://${text}`, secure: false };
  if (isValidGtin(text)) return { kind: "product", code: text };
  return { kind: "text", text };
}

/* ───────────── History export ───────────── */

export interface CsvRow {
  createdAt: number;
  kind: string;
  format: string;
  text: string;
  note: string;
}

const csvCell = (v: string) => {
  // Neutralise spreadsheet formula injection, then quote.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
};

export function codesToCsv(rows: CsvRow[]): string {
  const head = ["Date", "Type", "Format", "Content", "Note"].map(csvCell).join(",");
  const body = rows.map((r) => [new Date(r.createdAt).toISOString(), r.kind, r.format, r.text, r.note].map(csvCell).join(","));
  return [head, ...body].join("\r\n");
}

/* ───────────── Colours ───────────── */

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** WCAG contrast ratio, 1..21. */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Scanners need dark-on-light with decent contrast. Returns a warning or null. */
export function colourWarning(fg: string, bg: string): string | null {
  if (contrastRatio(fg, bg) < 3) return "Low contrast — some cameras may not read this code. Use a darker foreground.";
  if (luminance(fg) > luminance(bg)) return "Light-on-dark codes don't scan on every phone. Consider a dark foreground on a light background.";
  return null;
}
