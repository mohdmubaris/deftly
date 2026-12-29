"use client";
import { ChevronLeft, FilePenLine, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ReadDoc {
  name: string;
  /** Sanitised HTML (see sanitize.ts) — never raw file HTML. */
  html: string;
  /** Plain text, for AI and text → PDF. */
  text: string;
}

/** Read-only view of a Word/Markdown/text file, with "make it a PDF" options. */
export function DocViewer({ doc, onClose, onToPdf, busy }: { doc: ReadDoc; onClose: () => void; onToPdf: () => void; busy: boolean }) {
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-paper" data-testid="studio-doc-viewer">
      {/* Printing shows only the document. */}
      <style>{`@media print{body *{visibility:hidden!important}[data-print-root],[data-print-root] *{visibility:visible!important}[data-print-root]{position:absolute;inset:0 auto auto 0;width:100%;box-shadow:none!important;border:0!important;margin:0!important}}`}</style>
      <header className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close document">
          <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />
        </Button>
        <p className="min-w-0 flex-1 truncate font-semibold text-ink" title={doc.name}>
          {doc.name}
        </p>
        <Button variant="secondary" size="sm" onClick={() => window.print()} className="hidden sm:inline-flex">
          <Printer className="h-4 w-4" /> Print / Save as PDF
        </Button>
        <Button size="sm" onClick={onToPdf} disabled={busy} data-testid="studio-doc-to-pdf">
          <FilePenLine className="h-4 w-4" /> Edit as PDF
        </Button>
      </header>
      <div className="flex-1 overflow-y-auto px-3 py-6 sm:px-6">
        <article
          data-print-root
          dir="auto"
          className="studio-doc mx-auto max-w-3xl rounded-[18px] border border-line bg-surface p-6 text-[15px] leading-relaxed text-ink sm:p-10 [&_a]:text-accent [&_a]:underline [&_blockquote]:border-s-4 [&_blockquote]:border-line [&_blockquote]:ps-4 [&_blockquote]:text-ink-2 [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:text-3xl [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:text-xl [&_h3]:font-semibold [&_hr]:my-6 [&_hr]:border-line [&_img]:my-3 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-[14px] [&_li]:my-1 [&_ol]:list-decimal [&_ol]:ps-6 [&_p]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-[18px] [&_pre]:bg-surface-2 [&_pre]:p-4 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-line [&_td]:p-2 [&_th]:border [&_th]:border-line [&_th]:bg-surface-2 [&_th]:p-2 [&_ul]:list-disc [&_ul]:ps-6"
          // Safe: `html` comes only from sanitizeHtml()/markdownToHtml() (strict allowlist, no scripts or handlers).
          dangerouslySetInnerHTML={{ __html: doc.html }}
        />
        <p className="mx-auto mt-4 max-w-3xl text-center text-xs text-ink-3">Read-only preview · opened on your device, nothing uploaded. “Edit as PDF” lays the text out on pages you can sign and annotate; use Print → Save as PDF to keep the original look.</p>
      </div>
    </div>
  );
}
