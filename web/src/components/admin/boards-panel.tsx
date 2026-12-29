"use client";
import { Field, Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { KINDS, TEMPLATES, type BoardOptions } from "@/lib/boards/options";
import type { Settings } from "@/lib/config-schema";
import { Panel } from "./shared";

const ELEMENT = { note: "Notes", text: "Text", todo: "To-do lists", image: "Photos", file: "Files", link: "Links", table: "Tables", group: "Sections", folder: "Folders", shape: "Shapes" };
type Flag = { [K in keyof BoardOptions]: BoardOptions[K] extends boolean ? K : never }[keyof BoardOptions];

/** Everything people can do on boards, switched on or off for all of them. */
export function BoardsPanels({ draft, set }: { draft: Settings; set: (fn: (s: Settings) => void) => void }) {
  const b = draft.boards;
  const flag = (k: Flag, label: string, description?: string) => <Switch checked={b[k]} onChange={(v) => set((s) => void (s.boards[k] = v))} label={label} description={description} />;
  const number = (k: "maxPeople" | "maxFileMb" | "maxFilesPerCard", label: string, max: number, hint: string) => (
    <Field label={label} htmlFor={`bo-${k}`} hint={hint}>
      <Input id={`bo-${k}`} type="number" min={1} max={max} value={b[k]} onChange={(e) => set((s) => void (s.boards[k] = Math.min(max, Math.max(1, Math.round(Number(e.target.value) || 1)))))} />
    </Field>
  );
  return (
    <div className="grid gap-4" data-testid="admin-boards">
      <Panel title="Boards">
        {flag("enabled", "Boards are on", "Off hides Boards from the menus and pauses the page. People's boards stay safe on their devices and come back when you switch it on.")}
      </Panel>
      <Panel title="Sharing" description="Checked by the live service too, so nobody can get around these switches. Changes reach open boards within a minute.">
        <div className="grid gap-4">
          {flag("sharing", "People can share boards", "Off stops new sharing and closes shared boards for everyone except their owner.")}
          {flag("publicLink", "Allow “Everyone with the link”", "Off means a board only opens for people added by email.")}
          <div className="grid gap-4 sm:grid-cols-2">{number("maxPeople", "People per board", 100, "How many people an owner can add by email.")}</div>
        </div>
      </Panel>
      <Panel title="What people can add" description="Anything already on a board stays there when you switch its type off.">
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {KINDS.map((k) => (
            <Switch key={k} checked={b.elements[k]} onChange={(v) => set((s) => void (s.boards.elements[k] = v))} label={ELEMENT[k]} />
          ))}
        </div>
      </Panel>
      <Panel title="Options on each element">
        <div className="grid gap-4">
          {flag("style", "Style panel", "Text size, font, weight, colours, borders and corners.")}
          {flag("attachments", "Attach files to elements")}
          {flag("notes", "Small notes in the corner")}
          {flag("tags", "Tags")}
          {flag("reminders", "Reminders", "On tasks and elements. The title and time are kept on the server until it has rung, so phones can ring too.")}
          <Switch checked={draft.features.aiBoards} onChange={(v) => set((s) => void (s.features.aiBoards = v))} label="AI for boards" description="Also needs the Anthropic key in Integrations. Its credit prices are under Tools & AI." />
          {flag("aiImport", "Bring in a board with AI", "Rebuilds a board from a screenshot or an export of Notion, Trello and other apps. Works while AI for boards is on.")}
        </div>
      </Panel>
      <Panel title="Files">
        <div className="grid gap-4">
          {flag("drive", "Google Drive", "People can save boards and files in their own Drive.")}
          <div className="grid gap-4 sm:grid-cols-2">
            {number("maxFileMb", "Biggest file (MB)", 100, "Files stay on the person's device or Drive, so this costs you nothing.")}
            {number("maxFilesPerCard", "Files attached to one element", 20, "Up to 20.")}
          </div>
        </div>
      </Panel>
      <Panel title="Starting points" description="Shown when someone makes a new board. The empty board is always there.">
        <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {TEMPLATES.filter((t) => t.id !== "blank").map((t) => (
            <Switch key={t.id} checked={b.templates[t.id]} onChange={(v) => set((s) => void (s.boards.templates[t.id] = v))} label={t.name} description={t.hint} />
          ))}
        </div>
      </Panel>
      <Panel title="Text on the Boards page" description="What visitors read before they sign in.">
        <div className="grid gap-4">
          <Field label="Headline" htmlFor="bo-title">
            <Input id="bo-title" maxLength={80} value={b.title} onChange={(e) => set((s) => void (s.boards.title = e.target.value))} />
          </Field>
          <Field label="Text under it" htmlFor="bo-sub">
            <Input id="bo-sub" maxLength={200} value={b.subtitle} onChange={(e) => set((s) => void (s.boards.subtitle = e.target.value))} />
          </Field>
        </div>
      </Panel>
    </div>
  );
}
