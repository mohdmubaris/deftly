import type { Metadata } from "next";
import { PdfStudio } from "@/components/tools/pdf-editor/pdf-studio";
import { StorageNote } from "@/components/tools/storage-note";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "PDF Studio — view, sign, annotate, fill and share PDFs",
  description:
    "Open PDFs, Word documents, text and photos in your browser. Draw, highlight, add text and shapes, sign, fill forms, reorder and merge pages, then share the file back. Nothing is uploaded.",
  alternates: { canonical: "/tools/pdf-editor" },
};

export default function PdfEditorPage() {
  return (
    <ToolShell id="pdf-editor">
      <div className="space-y-8">
        <PdfStudio />
        <StorageNote ai />
      </div>
    </ToolShell>
  );
}
