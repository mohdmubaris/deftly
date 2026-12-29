/** Pure helpers for the Scan & PDF tool (no DOM, unit-tested). */

// ───────── Images → PDF layout ─────────

export type PageSizeId = "a4" | "letter" | "fit";
export type MarginId = "none" | "small" | "normal";

/** Page sizes in PDF points (1/72 inch), portrait. */
export const PAGE_SIZES: Record<Exclude<PageSizeId, "fit">, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export const MARGINS: Record<MarginId, number> = { none: 0, small: 18, normal: 36 };

export interface ImagePageLayout {
  pageW: number;
  pageH: number;
  /** Image box, PDF coordinates (origin bottom-left; symmetric so y works either way). */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Places an image on a page. A4/Letter pick portrait or landscape to match the image and centre it inside
 * the margins; "fit" makes the page the image's shape (long edge = A4 long edge) plus margins.
 */
export function layoutImagePage(imgW: number, imgH: number, size: PageSizeId, margin: number): ImagePageLayout {
  const m = Math.max(0, margin);
  const iw = Math.max(1, imgW);
  const ih = Math.max(1, imgH);
  if (size === "fit") {
    const scale = PAGE_SIZES.a4[1] / Math.max(iw, ih);
    const w = iw * scale;
    const h = ih * scale;
    return { pageW: w + 2 * m, pageH: h + 2 * m, x: m, y: m, w, h };
  }
  const [a, b] = PAGE_SIZES[size];
  const [pageW, pageH] = iw > ih ? [b, a] : [a, b];
  const boxW = Math.max(1, pageW - 2 * m);
  const boxH = Math.max(1, pageH - 2 * m);
  const scale = Math.min(boxW / iw, boxH / ih);
  const w = iw * scale;
  const h = ih * scale;
  return { pageW, pageH, x: (pageW - w) / 2, y: (pageH - h) / 2, w, h };
}

export type Rotation = 0 | 90 | 180 | 270;

export const rotateBy = (r: Rotation, delta: 90 | -90): Rotation => (((r + delta + 360) % 360) as Rotation);

/** Size of an image after rotating it by r degrees. */
export function rotatedSize(w: number, h: number, r: Rotation): { w: number; h: number } {
  return r % 180 === 0 ? { w, h } : { w: h, h: w };
}

/** Returns a copy of arr with the item at `from` moved to `to` (indices clamped). */
export function moveItem<T>(arr: readonly T[], from: number, to: number): T[] {
  const out = arr.slice();
  if (from < 0 || from >= out.length) return out;
  const target = Math.max(0, Math.min(out.length - 1, to));
  const [item] = out.splice(from, 1);
  out.splice(target, 0, item);
  return out;
}

// ───────── Signature placement ─────────

/** A rectangle as fractions (0..1) of the page *as displayed* (rotation applied), origin top-left. */
export interface FracRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfBox {
  /** Visible box of the unrotated page (crop box) in PDF points. */
  x0: number;
  y0: number;
  width: number;
  height: number;
  /** The page's /Rotate value (clockwise, multiple of 90). */
  rotation: number;
}

export interface PdfImagePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Counter-clockwise degrees for pdf-lib's drawImage `rotate`. */
  rotate: number;
}

/** Keeps a fractional rect fully on the page. */
export function clampRect(r: FracRect): FracRect {
  const w = Math.min(1, Math.max(0.02, r.w));
  const h = Math.min(1, Math.max(0.01, r.h));
  return { w, h, x: Math.min(1 - w, Math.max(0, r.x)), y: Math.min(1 - h, Math.max(0, r.y)) };
}

/**
 * Converts a rect drawn on the displayed (possibly rotated) page into pdf-lib drawImage options so the
 * image appears upright exactly where the user put it.
 */
export function fracRectToPdf(rect: FracRect, box: PdfBox): PdfImagePlacement {
  const rot = (((Math.round(box.rotation / 90) * 90) % 360) + 360) % 360;
  const { width: W, height: H, x0, y0 } = box;
  const dispW = rot % 180 === 0 ? W : H;
  const dispH = rot % 180 === 0 ? H : W;
  const u = rect.x * dispW;
  const v = (rect.y + rect.h) * dispH; // bottom-left corner of the image on screen
  const width = rect.w * dispW;
  const height = rect.h * dispH;
  let x: number;
  let y: number;
  switch (rot) {
    case 90:
      x = v;
      y = u;
      break;
    case 180:
      x = W - u;
      y = v;
      break;
    case 270:
      x = W - v;
      y = H - u;
      break;
    default:
      x = u;
      y = H - v;
  }
  return { x: x + x0, y: y + y0, width, height, rotate: rot };
}

// ───────── Chat with PDF ─────────

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Builds the `messages` array the API accepts: 1–20 items, starting and ending with the user, alternating,
 * each ≤ maxChars. Empty assistant turns (e.g. stopped before any text) are dropped with their question.
 */
export function buildChatPayload(history: ChatMessage[], maxMessages = 20, maxChars = 4000): ChatMessage[] {
  const clean: ChatMessage[] = [];
  for (const m of history) {
    const content = m.content.trim().slice(0, maxChars);
    if (!content) {
      // An empty assistant answer: drop the question it belonged to so roles keep alternating.
      if (m.role === "assistant" && clean.length && clean[clean.length - 1].role === "user") clean.pop();
      continue;
    }
    if (clean.length && clean[clean.length - 1].role === m.role) {
      // Merge accidental repeats (two user turns in a row).
      clean[clean.length - 1] = { role: m.role, content: `${clean[clean.length - 1].content}\n\n${content}`.slice(0, maxChars) };
      continue;
    }
    clean.push({ role: m.role, content });
  }
  while (clean.length && clean[clean.length - 1].role !== "user") clean.pop();
  let out = clean.slice(-maxMessages);
  while (out.length && out[0].role !== "user") out = out.slice(1);
  return out;
}

export type AnswerToken = { t: "text"; v: string } | { t: "bold"; v: string } | { t: "page"; v: number };

/** Splits an AI answer into plain text, **bold** runs and [Page N] citations (rendered as chips). */
export function parseAnswer(text: string): AnswerToken[] {
  const tokens: AnswerToken[] = [];
  const re = /\[(?:Page|p\.?|Pages?)\s*(\d{1,5})(?:\s*[-–,]\s*(\d{1,5}))?\]|\*\*([^*\n]+)\*\*/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) tokens.push({ t: "text", v: text.slice(last, m.index) });
    if (m[3] !== undefined) tokens.push({ t: "bold", v: m[3] });
    else {
      tokens.push({ t: "page", v: Number(m[1]) });
      if (m[2] !== undefined) tokens.push({ t: "page", v: Number(m[2]) });
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) tokens.push({ t: "text", v: text.slice(last) });
  return tokens;
}

// ───────── Fill form ─────────

export type FormFieldKind = "text" | "checkbox" | "dropdown" | "radio" | "date";

export interface FormFieldInfo {
  name: string;
  label: string;
  type: FormFieldKind;
  options?: string[];
  multiline?: boolean;
  maxLength?: number;
  readOnly?: boolean;
}

/** "topmostSubform[0].Page1[0].full_nameOfApplicant[0]" → "Full name of applicant" */
export function humanizeFieldName(name: string): string {
  const last = name.split(".").filter(Boolean).pop() ?? name;
  const words = last
    .replace(/\[\d+\]/g, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!words) return name;
  return words[0].toUpperCase() + words.slice(1);
}

const DATE_RE = /\b(date|dob|d\.o\.b|birth ?day|expiry|expires|issued)\b|date of birth/i;

/** Text fields whose name/label looks like a date are reported to the AI as "date". */
export function refineFieldType(type: FormFieldKind, name: string, label: string): FormFieldKind {
  if (type !== "text") return type;
  return DATE_RE.test(`${humanizeFieldName(name)} ${label}`) ? "date" : "text";
}

export interface ProfileField {
  key: string;
  label: string;
  type?: "text" | "email" | "tel";
  autoComplete?: string;
  wide?: boolean;
}

/** The "My details" profile — kept only in this browser (localStorage). */
export const PROFILE_FIELDS: ProfileField[] = [
  { key: "fullName", label: "Full name", autoComplete: "name" },
  { key: "firstName", label: "First name", autoComplete: "given-name" },
  { key: "lastName", label: "Last name", autoComplete: "family-name" },
  { key: "email", label: "Email", type: "email", autoComplete: "email" },
  { key: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { key: "dateOfBirth", label: "Date of birth", autoComplete: "bday" },
  { key: "nationality", label: "Nationality" },
  { key: "idNumber", label: "ID number (e.g. Emirates ID)" },
  { key: "passportNumber", label: "Passport number" },
  { key: "address", label: "Address", autoComplete: "street-address", wide: true },
  { key: "city", label: "City", autoComplete: "address-level2" },
  { key: "postalCode", label: "Postal code", autoComplete: "postal-code" },
  { key: "country", label: "Country", autoComplete: "country-name" },
  { key: "company", label: "Company", autoComplete: "organization" },
  { key: "jobTitle", label: "Job title", autoComplete: "organization-title" },
];

export const PROFILE_STORAGE_KEY = "snapdeft.myDetails";

export interface StoredProfile {
  values: Record<string, string>;
  extras: { label: string; value: string }[];
}

export function parseStoredProfile(raw: string | null): StoredProfile {
  const empty: StoredProfile = { values: {}, extras: [] };
  if (!raw) return empty;
  try {
    const j = JSON.parse(raw) as Partial<StoredProfile>;
    const values: Record<string, string> = {};
    if (j.values && typeof j.values === "object") {
      for (const [k, v] of Object.entries(j.values)) if (typeof v === "string") values[k] = v;
    }
    const extras = Array.isArray(j.extras)
      ? j.extras.filter((e): e is { label: string; value: string } => !!e && typeof e.label === "string" && typeof e.value === "string")
      : [];
    return { values, extras };
  } catch {
    return empty;
  }
}

/** Flattens the stored profile into the API shape (non-empty values; keys ≤ 60, values ≤ 500, ≤ 60 keys). */
export function profileForApi(p: StoredProfile): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (k: string, v: string) => {
    const key = k.trim().slice(0, 60);
    const val = v.trim().slice(0, 500);
    if (key && val && Object.keys(out).length < 60) out[key] = val;
  };
  for (const f of PROFILE_FIELDS) add(f.key, p.values[f.key] ?? "");
  for (const e of p.extras) add(e.label, e.value);
  return out;
}

/** Keyword rules for offline quick-fill, most specific first. */
const QUICK_RULES: { key: string; re: RegExp }[] = [
  { key: "email", re: /\be ?mail\b/ },
  { key: "dateOfBirth", re: /\b(date of birth|birth ?date|birthday|dob|d o b)\b/ },
  { key: "phone", re: /\b(phone|mobile|telephone|tel|cell|contact number)\b/ },
  { key: "firstName", re: /\b(first|given|fore) ?name\b/ },
  { key: "lastName", re: /\b(last|family|sur) ?name\b|\bsurname\b/ },
  { key: "company", re: /\b(company|employer|organi[sz]ation|business)\b/ },
  { key: "jobTitle", re: /\b(job ?title|position|occupation|designation|profession)\b/ },
  { key: "passportNumber", re: /\bpassport\b/ },
  { key: "idNumber", re: /\b(emirates ?id|national ?id|identity|id ?(no|number|card)|eid)\b/ },
  { key: "nationality", re: /\b(nationality|citizenship)\b/ },
  { key: "postalCode", re: /\b(zip|postal|post ?code|postcode|po box)\b/ },
  { key: "city", re: /\b(city|town|emirate)\b/ },
  { key: "country", re: /\bcountry\b/ },
  { key: "address", re: /\b(address|street|addr)\b/ },
  { key: "fullName", re: /\b(full ?name|name|applicant|signatory)\b/ },
];

const OTHER_PERSON_RE = /\b(emergency|spouse|husband|wife|father|mother|parent|guardian|witness|kin|reference|referee|beneficiary|sponsor|child|manager|supervisor)\b/;

function normalizeForMatch(s: string): string {
  return s
    .replace(/\[\d+\]/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_\-./:()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Offline fill: matches text/date fields to "My details" by keywords. Only fills fields it recognises. */
export function quickFill(fields: FormFieldInfo[], profile: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    if (f.readOnly || (f.type !== "text" && f.type !== "date")) continue;
    const last = f.name.split(".").pop() ?? f.name;
    const hay = normalizeForMatch(`${last} ${f.label}`);
    if (OTHER_PERSON_RE.test(hay)) continue; // about someone else — leave it for the user
    for (const rule of QUICK_RULES) {
      if (!rule.re.test(hay)) continue;
      const v = profile[rule.key]?.trim();
      if (v) out[f.name] = v;
      break;
    }
  }
  return out;
}

/** Keeps only AI suggestions that fit the field (checkbox → boolean, options must exist). */
export function sanitizeSuggestions(fields: FormFieldInfo[], values: Record<string, unknown>): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const f of fields) {
    if (!(f.name in values) || f.readOnly) continue;
    const v = values[f.name];
    if (f.type === "checkbox") {
      if (typeof v === "boolean") out[f.name] = v;
      else if (typeof v === "string" && /^(true|yes|on|1|x)$/i.test(v.trim())) out[f.name] = true;
      else if (typeof v === "string" && /^(false|no|off|0)$/i.test(v.trim())) out[f.name] = false;
    } else if (f.type === "dropdown" || f.type === "radio") {
      if (typeof v !== "string") continue;
      const match = f.options?.find((o) => o.toLowerCase() === v.trim().toLowerCase());
      if (match !== undefined) out[f.name] = match;
    } else if (typeof v === "string" || typeof v === "number") {
      const s = String(v);
      out[f.name] = f.maxLength ? s.slice(0, f.maxLength) : s;
    }
  }
  return out;
}

/** Splits OCR/PDF work into a readable plain-text file. */
export function joinPages(pages: string[]): string {
  if (pages.length <= 1) return (pages[0] ?? "").trim();
  return pages.map((p, i) => `— Page ${i + 1} —\n${p.trim()}`).join("\n\n");
}
