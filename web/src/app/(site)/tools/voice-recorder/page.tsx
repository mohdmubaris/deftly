import type { Metadata } from "next";
import { RecorderTool } from "@/components/tools/recorder/recorder-tool";
import { StorageNote } from "@/components/tools/storage-note";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "Voice Recorder — record, transcribe & summarise",
  description:
    "Record meetings and lectures in your browser with a live waveform and bookmarks, then get a transcript with speaker labels, an AI summary with action items, and export to Word, Notes or Google Docs.",
};

export default function VoiceRecorderPage() {
  return (
    <ToolShell id="recorder">
      <div className="space-y-6">
        <RecorderTool />
        <StorageNote ai />
      </div>
    </ToolShell>
  );
}
