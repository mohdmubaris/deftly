"use client";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Renders one PDF page to fit its container width (crisp on high-DPI screens), with an overlay slot.
 * Rendering happens off-screen first so quick page changes never fight over the visible canvas.
 */
export function PdfPageView({
  doc,
  pageNumber,
  children,
  className,
  onAspect,
  overlayProps,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  children?: ReactNode;
  className?: string;
  /** Called with displayed width / height once the page is known. */
  onAspect?: (aspect: number) => void;
  overlayProps?: HTMLAttributes<HTMLDivElement> & { [key: `data-${string}`]: string | undefined };
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [aspect, setAspect] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const onAspectRef = useRef(onAspect);
  useEffect(() => {
    onAspectRef.current = onAspect;
  });

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      const a = base.width / base.height;
      setAspect(a);
      onAspectRef.current?.(a);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: (width * dpr) / base.width });
      const off = document.createElement("canvas");
      off.width = Math.max(1, Math.floor(viewport.width));
      off.height = Math.max(1, Math.floor(viewport.height));
      task = page.render({ canvas: off, viewport });
      try {
        await task.promise;
      } catch {
        return; // cancelled or failed — keep the previous picture
      }
      const c = canvas.current;
      if (cancelled || !c) return;
      c.width = off.width;
      c.height = off.height;
      c.getContext("2d")?.drawImage(off, 0, 0);
      off.width = off.height = 0;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, width]);

  return (
    <div
      ref={wrap}
      dir="ltr"
      className={cn("relative w-full overflow-hidden rounded-[14px] bg-white shadow-[0_10px_40px_-18px_rgb(0_0_0/0.35)] ring-1 ring-line", className)}
      style={aspect ? { aspectRatio: String(aspect) } : { aspectRatio: "0.7071" }}
    >
      <canvas ref={canvas} aria-hidden className={cn("absolute inset-0 h-full w-full transition-opacity", ready ? "opacity-100" : "opacity-0")} />
      {!ready && <div className="skeleton absolute inset-0" />}
      <div {...overlayProps} className={cn("absolute inset-0", overlayProps?.className)}>
        {children}
      </div>
    </div>
  );
}
