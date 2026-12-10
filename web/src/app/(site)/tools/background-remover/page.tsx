import type { Metadata } from "next";
import { BackgroundTool } from "@/components/tools/background/background-tool";
import { StorageNote } from "@/components/tools/storage-note";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "Background Remover — transparent PNGs & product shots",
  description:
    "Remove the background from any photo in your browser, make one-tap marketplace product shots on white, batch-edit a whole catalogue, or generate a new background with AI. Free, private, no watermark.",
};

export default function BackgroundRemoverPage() {
  return (
    <ToolShell id="background">
      <div className="space-y-6">
        <BackgroundTool />
        <StorageNote ai />
      </div>
    </ToolShell>
  );
}
