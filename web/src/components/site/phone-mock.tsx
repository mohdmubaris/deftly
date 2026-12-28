import { House, LayoutGrid, Library, Settings } from "lucide-react";
import { TOOLS } from "@/lib/tools";
import { IslandDemo } from "./island-demo";
import { ToolIcon } from "./tool-icon";

/** Stylised iPhone showing the app, with a looping gradient ring and a live Dynamic Island. */
export function PhoneMock() {
  return (
    <div className="relative mx-auto w-[300px] animate-float sm:w-[320px]">
      <div className="ring-grad rounded-[54px] p-[3px] shadow-[0_40px_120px_-40px_var(--accent)]">
        <div className="relative overflow-hidden rounded-[51px] bg-[#0b0b0c] p-3">
          <div className="relative h-[600px] overflow-hidden rounded-[42px] bg-paper">
            <div className="absolute inset-x-0 top-3 z-10">
              <IslandDemo />
            </div>
            <div className="bg-accent absolute inset-x-0 top-0 h-56 opacity-90" />
            <div className="relative px-5 pt-16 text-white">
              <p className="text-sm opacity-85">Good evening</p>
              <p className="text-2xl font-medium tracking-tight">What are we doing today?</p>
              <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-black/25 p-3 backdrop-blur-md">
                <span className="grid h-11 w-11 place-items-center rounded-[12px] bg-white text-accent">
                  <ToolIcon id="scanner" size="sm" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">Scan a document</span>
                  <span className="block text-xs opacity-80">PDF, text & signature</span>
                </span>
              </div>
            </div>
            <div className="relative mt-6 grid grid-cols-3 gap-3 px-5">
              {TOOLS.map((t) => (
                <div key={t.id} className="flex flex-col items-center gap-1.5 rounded-[12px] bg-surface p-2.5 shadow-sm ring-1 ring-line">
                  <ToolIcon id={t.id} size="sm" />
                  <span className="text-center text-[10px] font-semibold leading-tight text-ink">{t.name.replace(" & ", " & ")}</span>
                </div>
              ))}
            </div>
            <div className="relative mx-5 mt-4 space-y-2">
              <div className="skeleton h-10" />
              <div className="skeleton h-10 opacity-70" />
            </div>
            <div className="glass absolute inset-x-4 bottom-4 flex items-center justify-around rounded-full border border-line py-2.5">
              {[House, LayoutGrid, Library, Settings].map((Icon, i) => (
                <span key={i} className={i === 0 ? "rounded-full bg-accent/15 p-2 text-accent" : "p-2 text-ink-3"}>
                  <Icon className="h-5 w-5" />
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
