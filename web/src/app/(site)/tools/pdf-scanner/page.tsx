import type { Metadata } from "next";
import { ScannerTool } from "@/components/tools/scanner/scanner-tool";
import { StorageNote } from "@/components/tools/storage-note";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "Scan & PDF — make, merge, compress, sign, OCR and chat with PDFs",
  description:
    "Turn photos into PDFs, merge and compress PDFs, sign them, read English and Arabic text (OCR), fill forms from your saved details, or ask your PDF questions. Free, in your browser.",
};

export default function PdfScannerPage() {
  return (
    <ToolShell id="scanner">
      <div className="space-y-8">
        <ScannerTool />
        <StorageNote ai />
      </div>
    </ToolShell>
  );
}
