import type { Metadata } from "next";
import { QrTool } from "@/components/tools/qr/qr-tool";
import { StorageNote } from "@/components/tools/storage-note";
import { ToolShell } from "@/components/tools/tool-shell";

export const metadata: Metadata = {
  title: "QR & Barcode — scan, create Wi-Fi codes and check prices",
  description:
    "Scan QR codes and barcodes with your camera or from a photo, create QR codes for links, contacts and Wi-Fi, keep a history with notes, and check prices from a product barcode. Free, in your browser.",
};

export default function QrBarcodePage() {
  return (
    <ToolShell id="qr">
      <div className="space-y-8">
        <QrTool />
        <StorageNote ai />
      </div>
    </ToolShell>
  );
}
