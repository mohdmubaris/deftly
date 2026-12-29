"use client";
import { Languages, Lightbulb, ListTodo, Mail, PenLine, Sheet as SheetIcon, Sparkles, TextQuote } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Sheet } from "@/components/tools/notes/sheet";
import { Button, ButtonLink } from "@/components/ui/button";
import { LensLoader } from "@/components/ui/lens-loader";
import { textCredits } from "@/lib/ai-pricing";
import { aiItems, bounds, describe, insideGroup, withFolders, type AiAction, type AiResult, type Board, type Item } from "@/lib/boards/model";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";

const JOBS: { action: AiAction; ask?: string; label: string; hint: string; icon: typeof Mail }[] = [
  { action: "table", label: "Make a spreadsheet", hint: "Ready for Excel", icon: SheetIcon },
  { action: "todo", label: "Find the to-dos", hint: "From your notes", icon: ListTodo },
  { action: "summary", label: "Summarise", hint: "The short version", icon: TextQuote },
  { action: "ideas", label: "More ideas", hint: "Six new ones", icon: Lightbulb },
  { action: "write", ask: "Improve this writing. Fix mistakes and make it clear, and keep the meaning and the language.", label: "Improve writing", hint: "Clear and correct", icon: PenLine },
  { action: "write", ask: "Write a short, friendly update I can send to my client: what is done, what is next, and what I need from them. Use only what is in the content.", label: "Client update", hint: "Ready to send", icon: Mail },
  { action: "write", ask: "Translate this into Arabic. If it is already in Arabic, translate it into English.", label: "Translate", hint: "Arabic and English", icon: Languages },
];

/** AI for a board. Only the text of the chosen cards is sent, and only when a button is pressed. */
export function AiPanel({ open, onClose, board, here, selected, onAdd }: { open: boolean; onClose: () => void; board: Board; here: Item[]; selected: Item[]; onAdd: (items: Item[]) => void }) {
  const { getToken } = useAuth();
  const { config } = useConfig();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; plans: boolean } | null>(null);
  const [ask, setAsk] = useState("");
  // A chosen section or folder brings along what is inside it.
  const picked = withFolders(board.items, new Set(selected.flatMap((g) => [g.id, ...(g.kind === "group" ? insideGroup(here, g).map((i) => i.id) : [])])));
  const from = selected.length ? board.items.filter((i) => picked.has(i.id)) : board.items;
  const text = open ? describe(from) : "";
  const credits = textCredits(text, config.credits.text);

  const run = async (label: string, action: AiAction, wish = "") => {
    setBusy(label);
    setError(null);
    try {
      const answer = await api<AiResult>("/api/v1/ai/board", { body: { action, text, ask: wish }, token: getToken });
      const b = bounds(selected.length ? selected : here);
      const list = aiItems(answer, b ? b.x + b.w + 48 : 0, b?.y ?? 0, Math.max(0, ...board.items.map((i) => i.z)) + 1);
      if (!list.length) return void setError({ text: "AI didn't find anything to add. Try choosing other cards.", plans: false });
      onAdd(list);
      setAsk("");
      onClose();
      toast("Added next to your cards", { description: "Not what you wanted? Tap undo." });
    } catch (e) {
      const code = e instanceof ApiClientError ? e.code : "";
      setError({ text: e instanceof ApiClientError ? e.message : "That didn't work. Please try again.", plans: code === "rate_limited" || code === "forbidden" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="AI for this board">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
        <Sparkles className="h-5 w-5 text-accent" strokeWidth={1.75} /> What should AI do?
      </h2>
      {!config.features.aiBoards ? (
        <p className="mt-3 text-[15px] leading-6 text-ink-2" data-testid="board-ai-off">AI for boards is coming soon. You can already download any to-do list or table as an Excel file for free.</p>
      ) : (
        <>
          <p className="mt-1 pe-8 text-sm text-ink-2">
            {selected.length ? `Works with the ${selected.length === 1 ? "card" : `${selected.length} cards`} you chose.` : "Works with the whole board."} Uses {credits} AI credit{credits === 1 ? "" : "s"}.
          </p>
          {busy ? (
            <div className="grid h-64 place-items-center text-center" aria-live="polite">
              <div>
                <LensLoader className="mx-auto" />
                <p className="mt-3 text-sm text-ink-2">{busy}</p>
              </div>
            </div>
          ) : (
            <>
              <form
                className="mt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (ask.trim()) void run("Working on it", board.items.length ? "write" : "board", ask);
                }}
              >
                <textarea
                  value={ask}
                  maxLength={1000}
                  rows={2}
                  dir="auto"
                  aria-label="Tell AI what you want"
                  onChange={(e) => setAsk(e.target.value)}
                  placeholder={board.items.length ? "Write a price list from these notes" : "Plan a website project for a café"}
                  className="w-full resize-none rounded-[18px] border border-line bg-surface p-3.5 text-base text-ink outline-none placeholder:text-ink-3 focus:border-accent"
                />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button type="submit" disabled={!ask.trim()}>{board.items.length ? "Write it" : "Build my board"}</Button>
                  {board.items.length > 0 && (
                    <Button variant="secondary" disabled={!ask.trim()} onClick={() => void run("Planning your board", "board", ask)}>
                      Plan groups for it
                    </Button>
                  )}
                </div>
              </form>
              {text && (
                <ul className="mt-4 grid grid-cols-2 gap-2">
                  {JOBS.map(({ label, hint, icon: Icon, action, ask: wish }) => (
                    <li key={label}>
                      <button type="button" onClick={() => void run(label, action, wish)} className="flex h-full w-full items-start gap-2.5 rounded-[18px] border border-line bg-surface p-3 text-start transition-transform active:scale-[0.98]">
                        <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-accent" strokeWidth={1.75} />
                        <span>
                          <span className="block text-sm font-medium leading-5 text-ink">{label}</span>
                          <span className="block text-xs text-ink-2">{hint}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {error && (
                <div role="alert" className="mt-4 rounded-[18px] bg-warning/12 p-3.5 text-sm leading-5 text-ink">
                  {error.text}
                  {error.plans && (
                    <ButtonLink href="/pricing" size="sm" className="mt-3 flex w-fit">
                      See plans
                    </ButtonLink>
                  )}
                </div>
              )}
              <p className="mt-4 text-xs leading-5 text-ink-2">Only the words on these cards are sent to the AI, never your photos or files.</p>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
