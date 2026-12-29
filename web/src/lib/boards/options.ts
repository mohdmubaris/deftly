/** What the owner of the site can switch on and off for boards, in the dashboard under Boards. Kept small: every page loads it. */
export const KINDS = ["note", "text", "todo", "image", "file", "link", "table", "group", "folder", "shape"] as const;
export const TEMPLATES = [
  { id: "blank", name: "Empty board", hint: "Start from scratch" },
  { id: "client", name: "Client project", hint: "Brief, tasks, files and links" },
  { id: "week", name: "Week plan", hint: "To do, doing and done" },
  { id: "ideas", name: "Ideas", hint: "Collect photos and thoughts" },
] as const;
export type TemplateId = (typeof TEMPLATES)[number]["id"];

type Switches<T extends string> = Record<T, boolean>;
const on = <T extends string>(ids: readonly T[]) => Object.fromEntries(ids.map((k) => [k, true])) as Switches<T>;

export interface BoardOptions {
  enabled: boolean;
  sharing: boolean;
  /** Boards can be opened by everyone who has the link. */
  publicLink: boolean;
  maxPeople: number;
  drive: boolean;
  attachments: boolean;
  notes: boolean;
  tags: boolean;
  style: boolean;
  reminders: boolean;
  /** AI rebuilds a board from a screenshot or an export of another app. */
  aiImport: boolean;
  maxFileMb: number;
  maxFilesPerCard: number;
  elements: Switches<(typeof KINDS)[number]>;
  templates: Switches<TemplateId>;
  title: string;
  subtitle: string;
}
export const DEFAULT_BOARD_OPTIONS: BoardOptions = {
  enabled: true,
  sharing: true,
  publicLink: true,
  maxPeople: 20,
  drive: true,
  attachments: true,
  notes: true,
  tags: true,
  style: true,
  reminders: true,
  aiImport: true,
  maxFileMb: 100,
  maxFilesPerCard: 20,
  elements: on(KINDS),
  templates: on(TEMPLATES.map((t) => t.id)),
  title: "Put a whole project on one board",
  subtitle: "Notes, photos, files and links side by side, for every client you work with. Drag things where they make sense.",
};
