import type { Metadata } from "next";
import { CompressorTool } from "@/components/tools/compressor/compressor-tool";
import { StorageNote } from "@/components/tools/storage-note";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "File & video compressor — fit under 16 MB for WhatsApp",
  description: "Compress videos, photos and PDFs in your browser. Fit under 16 MB for WhatsApp or 25 MB for email, batch many files and download them as a zip. Free, nothing uploaded.",
};

export default function CompressorPage() {
  return (
    <ToolShell id="compressor">
      <div className="space-y-8">
        <CompressorTool />
        <StorageNote />
      </div>
    </ToolShell>
  );
}
