"use client";
import { Combine, FilePenLine, Images, MessageSquareText, Minimize2, ScanText, Signature } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Segmented } from "@/components/ui/segmented";
import { ChatPdf } from "./chat-pdf";
import { CompressPdf } from "./compress-pdf";
import { FillForm } from "./fill-form";
import { MakePdf } from "./make-pdf";
import { MergePdf } from "./merge-pdf";
import { OcrTool } from "./ocr";
import { SignPdf } from "./sign-pdf";

const TABS = [
  { value: "make", label: "Make PDF", icon: <Images className="h-4 w-4" /> },
  { value: "merge", label: "Merge", icon: <Combine className="h-4 w-4" /> },
  { value: "compress", label: "Compress", icon: <Minimize2 className="h-4 w-4" /> },
  { value: "sign", label: "Sign", icon: <Signature className="h-4 w-4" /> },
  { value: "ocr", label: "Read text", icon: <ScanText className="h-4 w-4" /> },
  { value: "chat", label: "Chat with PDF", icon: <MessageSquareText className="h-4 w-4" /> },
  { value: "form", label: "Fill form", icon: <FilePenLine className="h-4 w-4" /> },
] as const;
type Tab = (typeof TABS)[number]["value"];
const isTab = (v: string): v is Tab => TABS.some((t) => t.value === v);

/** Scan & PDF: every sub-tool is a tab. Tabs stay mounted once opened so work isn't lost when switching. */
export function ScannerTool() {
  const [tab, setTab] = useState<Tab>("make");
  const [opened, setOpened] = useState<Set<Tab>>(() => new Set<Tab>(["make"]));

  const go = (t: Tab) => {
    setTab(t);
    setOpened((cur) => (cur.has(t) ? cur : new Set(cur).add(t)));
    if (typeof window !== "undefined") history.replaceState(null, "", `#${t}`);
  };

  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (isTab(h) && h !== "make") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- deep link (#sign, #chat…) read after mount
      setTab(h);
      setOpened((cur) => new Set(cur).add(h));
    }
  }, []);

  const panels: Record<Tab, ReactNode> = {
    make: <MakePdf />,
    merge: <MergePdf />,
    compress: <CompressPdf />,
    sign: <SignPdf />,
    ocr: <OcrTool />,
    chat: <ChatPdf onUseOcr={() => go("ocr")} />,
    form: <FillForm onUseSign={() => go("sign")} />,
  };

  return (
    <div className="space-y-6">
      <div data-testid="scanner-tabs" className="-mx-1 px-1">
        <Segmented ariaLabel="Scan & PDF tools" value={tab} onChange={go} options={TABS.map((t) => ({ ...t }))} className="w-full sm:w-fit" />
      </div>
      {TABS.map((t) =>
        opened.has(t.value) ? (
          <section key={t.value} hidden={tab !== t.value} aria-label={t.label} data-testid={`scanner-panel-${t.value}`} className="animate-rise">
            {panels[t.value]}
          </section>
        ) : null,
      )}
    </div>
  );
}
