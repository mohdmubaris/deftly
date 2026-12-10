import type { Metadata } from "next";
import { ConverterTool } from "@/components/tools/converter/converter-tool";
import { StorageNote } from "@/components/tools/storage-note";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "Image converter — HEIC, PNG, JPG, WebP & resize presets",
  description: "Convert HEIC, PNG, JPG, WebP and AVIF, resize for Instagram, WhatsApp or passport photos, and strip location data — in your browser, free.",
};

export default function ImageConverterPage() {
  return (
    <ToolShell id="converter">
      <div className="space-y-8">
        <ConverterTool />
        <StorageNote />
      </div>
    </ToolShell>
  );
}
