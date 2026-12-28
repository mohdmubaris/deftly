"use client";
import { Upload } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Big friendly drop target. Click, tap, drag & drop, or paste. */
export function Dropzone({
  accept,
  multiple,
  onFiles,
  title = "Drop files here",
  subtitle,
  icon,
  capture,
  className,
  testId,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title?: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  capture?: "environment" | "user";
  className?: string;
  testId?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (list: FileList | null) => {
    const files = list ? Array.from(list) : [];
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.current?.click())}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
      onPaste={(e) => take(e.clipboardData.files)}
      className={cn(
        "group flex min-h-48 cursor-pointer flex-col items-center justify-center gap-3 rounded-[16px] border-2 border-dashed p-8 text-center transition-all",
        over ? "scale-[1.01] border-accent bg-accent/6" : "border-line bg-surface hover:border-accent/60 hover:bg-accent/[0.03]",
        className,
      )}
    >
      <span className="grid h-14 w-14 place-items-center rounded-[12px] bg-accent/10 text-accent transition-transform group-hover:-translate-y-0.5">
        {icon ?? <Upload className="h-6 w-6" />}
      </span>
      <span className="text-lg font-semibold text-ink">{title}</span>
      {subtitle && <span className="max-w-md text-sm text-ink-2">{subtitle}</span>}
      <input
        ref={input}
        data-testid={testId}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        capture={capture}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
