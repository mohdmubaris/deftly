"use client";
import { Check, CircleStop, Copy, MessageSquareText, ScanText, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AiBadge } from "@/components/site/ai-badge";
import { SignInGate } from "@/components/tools/sign-in-gate";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { LensLoader } from "@/components/ui/lens-loader";
import { api, ApiClientError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useConfig } from "@/lib/client/config";
import { haptic } from "@/lib/client/haptics";
import { cn } from "@/lib/utils/cn";
import { formatBytes } from "@/lib/utils/format";
import { assemblePdfText } from "@/lib/utils/pdf-text";
import { Busy, FileSummary, nextId, toastAiError } from "./common";
import { buildChatPayload, parseAnswer, type ChatMessage } from "./logic";
import { extractPdfText, friendlyError, isPdf } from "./pdf";

interface Msg extends ChatMessage {
  id: string;
  error?: boolean;
  stopped?: boolean;
}

const SUGGESTIONS = ["Summarise this", "List key dates", "What are the action items?"];
const MB = 1024 * 1024;

export function ChatPdf({ onUseOcr }: { onUseOcr?: () => void }) {
  const { config } = useConfig();
  return (
    <SignInGate enabled={config.features.aiChat} what="chat with PDF">
      <ChatInner onUseOcr={onUseOcr} />
    </SignInGate>
  );
}

function ChatInner({ onUseOcr }: { onUseOcr?: () => void }) {
  const { config } = useConfig();
  const { getToken } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<{ text: string; truncated: boolean; pagesIncluded: number; pages: number } | null>(null);
  const [reading, setReading] = useState<number | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const pick = async (files: File[]) => {
    const f = files[0];
    if (!f || !isPdf(f)) return void toast.error("Please choose a PDF file.");
    setReading(0);
    try {
      const pages = await extractPdfText(f, setReading);
      const assembled = assemblePdfText(pages, config.limits.maxPdfChars);
      setFile(f);
      setDoc({ ...assembled, pages: pages.length });
      setMessages([]);
    } catch (e) {
      toast.error(friendlyError(e, "Couldn't read this PDF."));
    } finally {
      setReading(null);
    }
  };

  const ask = async (question: string) => {
    const q = question.trim().slice(0, 4000);
    if (!q || !doc || !file || streaming) return;
    const user: Msg = { id: nextId("m"), role: "user", content: q };
    const answer: Msg = { id: nextId("m"), role: "assistant", content: "" };
    const history = [...messages.map((m) => (m.error ? { ...m, content: "" } : m)), user];
    const payload = buildChatPayload(history);
    const body = { documentName: file.name.slice(0, 200), documentText: doc.text, messages: payload };
    const bytes = new Blob([JSON.stringify(body)]).size;
    if (bytes > config.limits.maxUploadMb * MB) {
      toast.error("This PDF has too much text to send", { description: `${formatBytes(bytes)} — the limit is ${config.limits.maxUploadMb} MB.` });
      return;
    }
    setMessages((cur) => [...cur, user, answer]);
    setInput("");
    setStreaming(true);
    const ctrl = new AbortController();
    abort.current = ctrl;
    const update = (patch: Partial<Msg> | ((m: Msg) => Partial<Msg>)) =>
      setMessages((cur) => cur.map((m) => (m.id === answer.id ? { ...m, ...(typeof patch === "function" ? patch(m) : patch) } : m)));
    try {
      const res = await api<Response>("/api/v1/ai/pdf-chat", { body, token: getToken, signal: ctrl.signal, raw: true });
      if (!res.body) throw new Error("No answer came back. Please try again.");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (chunk) update((m) => ({ content: m.content + chunk }));
      }
      const tail = decoder.decode();
      if (tail) update((m) => ({ content: m.content + tail }));
      haptic("success");
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        update({ stopped: true });
      } else {
        haptic("error");
        const msg = toastAiError(e instanceof ApiClientError ? e : new Error(friendlyError(e, "The answer was interrupted. Please try again.")), "The answer was interrupted. Please try again.");
        update((m) => (m.content ? { stopped: true } : { error: true, content: msg }));
      }
    } finally {
      setStreaming(false);
      abort.current = null;
    }
  };

  const copy = async (m: Msg) => {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopied(m.id);
      haptic("tick");
      setTimeout(() => setCopied((c) => (c === m.id ? null : c)), 1500);
    } catch {
      toast.error("Couldn't copy — select the text and copy it manually.");
    }
  };

  if (reading !== null) return <Busy label="Reading your PDF…" value={reading} />;

  if (!file || !doc) {
    return (
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={pick}
        testId="chat-dropzone"
        icon={<MessageSquareText className="h-6 w-6" />}
        title="Add a PDF to chat with"
        subtitle={
          <>
            <AiBadge credits={1} className="mb-1" /> per question. Text is pulled out in your browser; only that text is sent to answer you — nothing is stored.
          </>
        }
      />
    );
  }

  const noText = !doc.text.replace(/\[Page \d+\]/g, "").trim();

  return (
    <div className="space-y-4">
      <FileSummary
        file={file}
        detail={`${doc.pages} page${doc.pages === 1 ? "" : "s"}`}
        onClear={() => {
          abort.current?.abort();
          setFile(null);
          setDoc(null);
          setMessages([]);
        }}
      />
      {doc.truncated && (
        <p className="rounded-[18px] bg-warning/12 px-4 py-3 text-sm text-ink" role="status">
          This PDF is long, so answers use the first {doc.pagesIncluded} of {doc.pages} pages.
        </p>
      )}

      {noText ? (
        <div className="card space-y-3 p-6 text-center" data-testid="chat-no-text">
          <ScanText className="mx-auto h-6 w-6 text-ink-3" />
          <p className="font-semibold text-ink">📄 This PDF has no selectable text</p>
          <p className="text-sm text-ink-2">It&apos;s probably a scan or photo. Read its text first, then copy it into a new PDF or ask about it.</p>
          {onUseOcr && (
            <Button variant="secondary" className="mx-auto" onClick={onUseOcr}>
              <ScanText className="h-4 w-4" /> Go to Read text
            </Button>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden p-0">
          <div ref={scroller} className="max-h-[62vh] min-h-56 space-y-4 overflow-y-auto p-4 sm:p-5" aria-live="polite" data-testid="chat-log">
            {!messages.length && (
              <div className="space-y-3 py-6 text-center">
                <Sparkles className="mx-auto h-6 w-6 text-accent" />
                <p className="font-semibold text-ink">
                  📄 Ask anything about this PDF <AiBadge credits={1} className="ms-1" />
                </p>
                <p className="text-xs text-ink-2">Each question uses 1 AI credit for about every 25 pages.</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => ask(s)}
                      data-testid="chat-suggestion"
                      className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:border-accent/60 hover:bg-accent/5"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end" data-testid="chat-message" data-role="user">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-[24px] rounded-ee-md bg-accent px-4 py-2.5 text-[15px] text-accent-ink" dir="auto">
                    {m.content}
                  </p>
                </div>
              ) : (
                <div key={m.id} className="flex flex-col items-start gap-1.5" data-testid="chat-message" data-role="assistant">
                  <div
                    className={cn(
                      "max-w-[92%] rounded-[24px] rounded-es-md border px-4 py-3 text-[15px] leading-relaxed",
                      m.error ? "border-danger/30 bg-danger/5 text-danger" : "border-line bg-surface-2 text-ink",
                    )}
                    dir="auto"
                  >
                    {m.content ? <Answer text={m.content} /> : <LensLoader size={24} label="Thinking" />}
                    {m.stopped && <span className="ms-1 text-xs text-ink-3">(stopped)</span>}
                  </div>
                  {m.content && !m.error && !(streaming && m.id === messages[messages.length - 1]?.id) && (
                    <button type="button" onClick={() => copy(m)} className="inline-flex items-center gap-1 px-2 text-xs font-medium text-ink-2 hover:text-ink">
                      {copied === m.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === m.id ? "Copied" : "Copy answer"}
                    </button>
                  )}
                </div>
              ),
            )}
          </div>
          <form
            className="flex items-end gap-2 border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              placeholder="Ask a question…"
              aria-label="Your question"
              rows={1}
              maxLength={4000}
              dir="auto"
              className="max-h-40 min-h-11 w-full resize-none rounded-[14px] border border-line bg-surface px-3.5 py-2.5 text-[15px] leading-relaxed text-ink outline-none transition placeholder:text-ink-3 focus:border-accent focus:ring-4 focus:ring-accent/15"
              data-testid="chat-input"
            />
            {streaming ? (
              <Button type="button" variant="secondary" size="icon" className="h-11 w-11 shrink-0" aria-label="Stop" onClick={() => abort.current?.abort()} data-testid="chat-stop">
                <CircleStop className="h-5 w-5" />
              </Button>
            ) : (
              <Button type="submit" size="icon" className="h-11 w-11 shrink-0" aria-label="Send" disabled={!input.trim()} data-testid="chat-send">
                <Send className="h-5 w-5 rtl:-scale-x-100" />
              </Button>
            )}
          </form>
        </div>
      )}
      <p className="text-xs text-ink-3">AI can make mistakes — check important details against the page it cites.</p>
    </div>
  );
}

/** Renders an answer with **bold** and [Page N] citation chips. */
function Answer({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-wrap">
      {parseAnswer(text).map((t, i) =>
        t.t === "page" ? (
          <span key={i} className="mx-0.5 inline-flex items-center rounded-full bg-accent/12 px-2 py-0.5 align-baseline text-[11px] font-semibold text-accent" title={`Page ${t.v}`}>
            p. {t.v}
          </span>
        ) : t.t === "bold" ? (
          <strong key={i} className="font-semibold">
            {t.v}
          </strong>
        ) : (
          <span key={i}>{t.v}</span>
        ),
      )}
    </span>
  );
}
