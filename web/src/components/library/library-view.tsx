"use client";
import { Download, FileText, FolderOpen, Search, StickyNote, Trash, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { ToolIcon } from "@/components/site/tool-icon";
import { downloadBlob } from "@/lib/client/files";
import { deleteCode, deleteLocalFile, listCodes, listLocalFiles, LOCAL_CHANGE_EVENT, updateCodeNote, type CodeRecord, type LocalFile } from "@/lib/client/local-store";
import { TOOLS, toolById, type ToolId } from "@/lib/tools";
import { formatBytes } from "@/lib/utils/format";

type Tab = "files" | "codes";
const dateFmt = (t: number) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(t);

function Preview({ file, onClose }: { file: LocalFile; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const u = URL.createObjectURL(file.blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL lifecycle
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const t = file.type;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose} role="dialog" aria-label={file.name}>
      <div className="glass relative max-h-[90vh] w-full max-w-3xl overflow-auto rounded-[16px] border border-line p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="truncate font-semibold text-ink">{file.name}</p>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-surface-2" aria-label="Close preview">
            <X className="h-5 w-5" />
          </button>
        </div>
        {url &&
          (t.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img src={url} alt={file.name} className="mx-auto max-h-[70vh] rounded-[12px] bg-[repeating-conic-gradient(var(--surface-2)_0_25%,transparent_0_50%)] bg-[length:20px_20px]" />
          ) : t.startsWith("video/") ? (
            <video src={url} controls className="w-full rounded-[12px]" />
          ) : t.startsWith("audio/") ? (
            <audio src={url} controls className="w-full" />
          ) : t === "application/pdf" ? (
            <iframe src={url} title={file.name} className="h-[70vh] w-full rounded-[12px] bg-white" />
          ) : t.startsWith("text/") ? (
            <TextPreview blob={file.blob} />
          ) : (
            <p className="py-10 text-center text-ink-2">No preview for this file type — download it to open.</p>
          ))}
        <div className="mt-4 flex justify-end">
          <Button onClick={() => downloadBlob(file.blob, file.name)}>
            <Download className="h-4 w-4" /> Download
          </Button>
        </div>
      </div>
    </div>
  );
}

function TextPreview({ blob }: { blob: Blob }) {
  const [text, setText] = useState("");
  useEffect(() => void blob.text().then(setText), [blob]);
  return <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-[12px] bg-surface-2 p-4 text-sm text-ink">{text}</pre>;
}

export function LibraryView() {
  const [tab, setTab] = useState<Tab>("files");
  const [files, setFiles] = useState<LocalFile[] | null>(null);
  const [codes, setCodes] = useState<CodeRecord[] | null>(null);
  const [q, setQ] = useState("");
  const [tool, setTool] = useState<ToolId | "all">("all");
  const [preview, setPreview] = useState<LocalFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    listLocalFiles()
      .then(setFiles)
      .catch((e: Error) => (setFiles([]), setError(e.message)));
    listCodes()
      .then(setCodes)
      .catch(() => setCodes([]));
  }, []);
  useEffect(() => {
    load();
    window.addEventListener(LOCAL_CHANGE_EVENT, load);
    return () => window.removeEventListener(LOCAL_CHANGE_EVENT, load);
  }, [load]);

  const shownFiles = useMemo(() => (files ?? []).filter((f) => (tool === "all" || f.tool === tool) && f.name.toLowerCase().includes(q.toLowerCase())), [files, tool, q]);
  const shownCodes = useMemo(() => (codes ?? []).filter((c) => `${c.text} ${c.note}`.toLowerCase().includes(q.toLowerCase())), [codes, q]);

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="animate-rise">
          <h1 className="text-[28px] font-medium tracking-[-0.02em] text-ink sm:text-4xl">My files</h1>
          <p className="mt-1 max-w-xl text-ink-2">
            Kept <strong className="text-ink">in this browser only</strong> — never on our servers. Clearing your browser data deletes them. Turn this off anytime in{" "}
            <Link href="/account" className="text-accent hover:underline">
              Account
            </Link>
            .
          </p>
        </div>
        <Segmented
          ariaLabel="Show"
          value={tab}
          onChange={setTab}
          options={[
            { value: "files", label: `Files${files ? ` · ${files.length}` : ""}` },
            { value: "codes", label: `Codes${codes ? ` · ${codes.length}` : ""}` },
          ]}
        />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "files" ? "Search files" : "Search codes and notes"} className="ps-10" aria-label="Search" data-testid="library-search" />
        </div>
        {tab === "files" && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {(["all", ...TOOLS.map((t) => t.id)] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(id)}
                className={`whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition ${tool === id ? "bg-accent text-accent-ink" : "bg-surface-2 text-ink-2 hover:text-ink"}`}
              >
                {id === "all" ? "All" : toolById(id).name}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <p className="mt-4 rounded-[12px] bg-warning/12 p-4 text-sm text-warning">{error}</p>}

      {tab === "files" ? (
        files === null ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-20" />)}</div>
        ) : shownFiles.length === 0 ? (
          <Empty title={files.length ? "No files match" : "Nothing here yet"} text={files.length ? "Try another search or filter." : "Results you create with any tool will appear here when “Keep results in this browser” is on."} />
        ) : (
          <ul className="mt-6 grid gap-3 sm:grid-cols-2" data-testid="library-files">
            {shownFiles.map((f) => (
              <li key={f.id} className="card flex items-center gap-3 p-3.5">
                <button type="button" onClick={() => setPreview(f)} className="flex min-w-0 flex-1 items-center gap-3 text-start" aria-label={`Preview ${f.name}`}>
                  <ToolIcon id={f.tool} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{f.name}</span>
                    <span className="block text-xs text-ink-3">
                      {formatBytes(f.size)} · {dateFmt(f.createdAt)}
                    </span>
                  </span>
                </button>
                <Button variant="ghost" size="icon" aria-label={`Download ${f.name}`} onClick={() => downloadBlob(f.blob, f.name)}>
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${f.name}`}
                  className="text-danger"
                  onClick={async () => {
                    await deleteLocalFile(f.id);
                    toast.success("Deleted from this browser");
                  }}
                >
                  <Trash className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : codes === null ? (
        <div className="mt-6 grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16" />)}</div>
      ) : shownCodes.length === 0 ? (
        <Empty title={codes.length ? "No codes match" : "No codes yet"} text="Codes you scan or create in QR & Barcode are saved here with your notes." href="/tools/qr-barcode" cta="Open QR & Barcode" />
      ) : (
        <ul className="mt-6 grid gap-3" data-testid="library-codes">
          {shownCodes.map((c) => (
            <CodeRow key={c.id} code={c} />
          ))}
        </ul>
      )}

      {preview && <Preview file={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}

function CodeRow({ code }: { code: CodeRecord }) {
  const [note, setNote] = useState(code.note);
  return (
    <li className="card p-4">
      <div className="flex items-start gap-3">
        <ToolIcon id="qr" size="sm" />
        <div className="min-w-0 flex-1">
          <p className="break-all font-mono text-sm text-ink">{code.text}</p>
          <p className="mt-0.5 text-xs text-ink-3">
            {code.kind === "scanned" ? "Scanned" : "Created"} · {code.format} · {dateFmt(code.createdAt)}
          </p>
          <label className="mt-2 flex items-center gap-2">
            <StickyNote className="h-4 w-4 shrink-0 text-ink-3" />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => note !== code.note && updateCodeNote(code.id, note).then(() => toast.success("Note saved"))}
              placeholder="Add a note…"
              className="w-full bg-transparent text-sm text-ink-2 outline-none placeholder:text-ink-3"
              aria-label="Note"
            />
          </label>
        </div>
        <Button variant="ghost" size="icon" className="text-danger" aria-label="Delete code" onClick={() => deleteCode(code.id)}>
          <Trash className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}

function Empty({ title, text, href = "/tools", cta = "Open a tool" }: { title: string; text: string; href?: string; cta?: string }) {
  return (
    <div className="card mt-6 flex flex-col items-center p-10 text-center" data-testid="library-empty">
      <span className="bg-accent grid h-14 w-14 animate-float place-items-center rounded-[12px] text-accent-ink">
        <FolderOpen className="h-7 w-7" />
      </span>
      <p className="mt-4 text-lg font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-ink-2">{text}</p>
      <ButtonLink href={href} className="mt-5" size="sm">
        <FileText className="h-4 w-4" /> {cta}
      </ButtonLink>
    </div>
  );
}
