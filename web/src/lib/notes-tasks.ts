/**
 * Voice → to-do (POST /api/v1/ai/tasks): request/response schemas and the pure helpers that turn the
 * model's local-time answers into real ISO instants. Shared by the route, the client and the tests.
 */
import { z } from "zod";

export const MAX_TASK_TEXT = 20_000;
export const MAX_TASKS = 25;

/** True when `tz` is an IANA time zone this runtime knows. */
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const tasksRequestSchema = z.object({
  text: z.string().trim().min(1, "Say or type something first").max(MAX_TASK_TEXT, `Keep it under ${MAX_TASK_TEXT.toLocaleString("en-US")} characters`),
  /** IANA zone, e.g. "Asia/Dubai". */
  timeZone: z.string().max(64).refine(isValidTimeZone, "Unknown time zone").optional().default("UTC"),
  /** The client's current time (ISO). Used to resolve "tomorrow", "Friday", "in 2 hours". */
  now: z
    .string()
    .max(40)
    .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date")
    .optional(),
  /** BCP-47 language hint for the summary, e.g. "en", "ar". */
  locale: z.string().regex(/^[a-zA-Z]{2,3}(-[A-Za-z0-9]{2,8})*$/).max(20).optional(),
});
export type TasksRequest = z.infer<typeof tasksRequestSchema>;

/** Raw shape the model returns (local wall-clock times, no offsets). */
export const aiTasksOutputSchema = z.object({
  summaryTitle: z.string(),
  summary: z.string(),
  tasks: z.array(
    z.object({
      title: z.string(),
      notes: z.string().nullable(),
      /** "YYYY-MM-DD" (all day) or "YYYY-MM-DDTHH:mm" in the person's local time, or null. */
      due: z.string().nullable(),
      priority: z.enum(["low", "medium", "high"]),
    }),
  ),
});
export type AiTasksOutput = z.infer<typeof aiTasksOutputSchema>;

/** JSON schema for structured output (mirrors aiTasksOutputSchema). */
export const AI_TASKS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summaryTitle", "summary", "tasks"],
  properties: {
    summaryTitle: { type: "string" },
    summary: { type: "string" },
    tasks: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "notes", "due", "priority"],
        properties: {
          title: { type: "string" },
          notes: { anyOf: [{ type: "string" }, { type: "null" }] },
          due: { anyOf: [{ type: "string" }, { type: "null" }] },
          priority: { type: "string", enum: ["low", "medium", "high"] },
        },
      },
    },
  },
} as const;

export interface SuggestedTask {
  title: string;
  notes?: string;
  /** ISO 8601 instant (UTC "Z"), when a due date was mentioned. */
  due?: string;
  /** True when only a date was mentioned (no time). */
  allDay?: boolean;
  priority: "low" | "medium" | "high";
}
export interface TasksResponse {
  tasks: SuggestedTask[];
  summary: { title: string; text: string };
}

export const tasksResponseSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        notes: z.string().max(1000).optional(),
        due: z
          .string()
          .refine((s) => !Number.isNaN(Date.parse(s)))
          .optional(),
        allDay: z.boolean().optional(),
        priority: z.enum(["low", "medium", "high"]),
      }),
    )
    .max(MAX_TASKS),
  summary: z.object({ title: z.string().max(120), text: z.string().max(2000) }),
});

/** Offset (ms) of `tz` from UTC at a given instant. */
export function tzOffsetMs(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * Wall-clock time in `tz` → UTC instant. Handles DST: a time in the spring-forward gap moves
 * forward (02:30 → 03:30); an ambiguous fall-back time resolves to the first occurrence.
 */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, tz: string): number {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  const o1 = tzOffsetMs(wall - 12 * 3_600_000, tz);
  const o2 = tzOffsetMs(wall + 12 * 3_600_000, tz);
  // Try both candidate offsets; prefer the one that round-trips to the same wall time.
  const cands = [wall - o1, wall - o2];
  for (const c of cands.sort((a, b) => a - b)) {
    if (c + tzOffsetMs(c, tz) === wall) return c;
  }
  // In a gap: use the offset before the change, which lands after the gap.
  return wall - Math.min(o1, o2);
}

/** Wall-clock "now" in `tz`, formatted for the prompt: "2026-12-10T09:30 (Thursday)". */
export function localNowLabel(now: Date, tz: string): string {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", weekday: "long", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute} (${p.weekday})`;
}

/** Local "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" in `tz` → ISO, or null when it isn't a real date. */
export function resolveDue(due: string | null | undefined, tz: string): { iso: string; allDay: boolean } | null {
  if (!due) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?/.exec(due.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1) return null; // e.g. 2026-02-30
  const allDay = m[4] === undefined;
  const h = allDay ? 9 : Number(m[4]);
  const mi = allDay ? 0 : Number(m[5]);
  if (h > 23 || mi > 59) return null;
  return { iso: new Date(zonedToUtc(y, mo, d, h, mi, tz)).toISOString(), allDay };
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** Validates and cleans the model's answer: trims, de-duplicates, caps the count, resolves dates. */
export function cleanTasks(raw: unknown, tz: string): TasksResponse {
  const parsed = aiTasksOutputSchema.safeParse(raw);
  if (!parsed.success) return { tasks: [], summary: { title: "", text: "" } };
  const seen = new Set<string>();
  const tasks: SuggestedTask[] = [];
  for (const t of parsed.data.tasks) {
    const title = clip(tidy(t.title), 200);
    const key = title.toLowerCase();
    if (!title || seen.has(key)) continue;
    seen.add(key);
    const due = resolveDue(t.due, tz);
    const notes = t.notes ? clip(t.notes.trim(), 1000) : "";
    tasks.push({ title, priority: t.priority, ...(notes ? { notes } : {}), ...(due ? { due: due.iso, allDay: due.allDay } : {}) });
    if (tasks.length >= MAX_TASKS) break;
  }
  return { tasks, summary: { title: clip(tidy(parsed.data.summaryTitle), 120), text: clip(parsed.data.summary.trim(), 2000) } };
}
