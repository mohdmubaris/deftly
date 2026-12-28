import type { Metadata } from "next";
import { NotesTool } from "@/components/tools/notes/notes-tool";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "Notes & To-do — pastel notes, reminders and voice to-do lists",
  description:
    "Free notes and to-do lists that stay on your device: pastel notes with checklists and tags, to-dos with due dates, reminders and tones — and speak a voice note to get an AI to-do list.",
};

export default function NotesPage() {
  return (
    <ToolShell id="notes">
      <NotesTool />
    </ToolShell>
  );
}
