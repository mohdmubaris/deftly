"use client";
import { Clock, QrCode, ScanLine } from "lucide-react";
import { useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import { CreateTab } from "./create-tab";
import { HistoryTab } from "./history-tab";
import { ScanTab } from "./scan-tab";

type Tab = "scan" | "create" | "history";

export function QrTool() {
  const [tab, setTab] = useState<Tab>("scan");
  return (
    <div className="card space-y-5 p-5 sm:p-6" data-testid="qr-tool">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          ariaLabel="QR and barcode tools"
          value={tab}
          onChange={setTab}
          options={[
            { value: "scan", label: "Scan", icon: <ScanLine className="h-4 w-4" /> },
            { value: "create", label: "Create", icon: <QrCode className="h-4 w-4" /> },
            { value: "history", label: "History", icon: <Clock className="h-4 w-4" /> },
          ]}
        />
        <p className="text-xs text-ink-2">Scanning, creating, Wi-Fi codes and history are free and unlimited — all on your device.</p>
      </div>
      <div role="tabpanel" aria-label={tab}>
        {tab === "scan" && <ScanTab />}
        {tab === "create" && <CreateTab />}
        {tab === "history" && <HistoryTab />}
      </div>
    </div>
  );
}
