"use client";
import { ListTodo, Mic, Settings, StickyNote } from "lucide-react";
import { useEffect, useState } from "react";
import { Sparkle } from "@/components/site/ai-badge";
import { LensLoader } from "@/components/ui/lens-loader";
import { Segmented } from "@/components/ui/segmented";
import { NotesBoard } from "./notes-board";
import type { TodoView } from "./notes-model";
import { NotesSettingsPanel } from "./notes-settings";
import { TodaySummaryCard } from "./today-card";
import { TodosPanel } from "./todos-panel";
import { useNotesData, useNow } from "./use-notes-data";
import { VoiceTasks } from "./voice-tasks";

type Tab = "todos" | "notes" | "voice" | "settings";
const TABS: Tab[] = ["todos", "notes", "voice", "settings"];
const VIEWS: TodoView[] = ["today", "upcoming", "all", "done"];

export function NotesTool() {
  const { data, error } = useNotesData();
  const now = useNow();
  const [tab, setTab] = useState<Tab>("todos");
  const [view, setView] = useState<TodoView>("today");

  // Deep links: /tools/notes?tab=notes, ?view=upcoming (used by the Today card and home-screen shortcuts).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab") as Tab | null;
    const v = q.get("view") as TodoView | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the URL once after mount
    if (t && TABS.includes(t)) setTab(t);
    if (v && VIEWS.includes(v)) setView(v);
  }, []);

  if (error) {
    return (
      <div className="card p-6 text-center">
        <p className="font-semibold text-ink">We couldn&apos;t open your notes</p>
        <p className="mt-1 text-sm text-ink-2">{error} Private browsing can block on-device storage — try a normal window.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="notes-tool">
      <Segmented
        ariaLabel="Notes & To-do"
        value={tab}
        onChange={setTab}
        options={[
          { value: "todos", label: "To-dos", icon: <ListTodo className="h-4 w-4" /> },
          { value: "notes", label: "Notes", icon: <StickyNote className="h-4 w-4" /> },
          { value: "voice", label: "Voice → to-do", icon: <span className="flex items-center gap-0.5"><Mic className="h-4 w-4" /><Sparkle className="h-3 w-3" /></span> },
          { value: "settings", label: "Settings", icon: <Settings className="h-4 w-4" /> },
        ]}
      />

      {!data ? (
        <LensLoader className="mx-auto my-12" />
      ) : tab === "todos" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <TodosPanel key={view} todos={data.todos} lists={data.lists} now={now} initialView={view} />
          <aside className="hidden lg:block">
            <TodaySummaryCard className="sticky top-28" />
          </aside>
        </div>
      ) : tab === "notes" ? (
        <NotesBoard notes={data.notes} />
      ) : tab === "voice" ? (
        <VoiceTasks lists={data.lists} onSaved={() => setTab("todos")} />
      ) : (
        <NotesSettingsPanel />
      )}
    </div>
  );
}
