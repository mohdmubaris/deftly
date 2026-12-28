"use client";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Circle,
  Download,
  Eraser,
  FileText,
  FormInput,
  Hand,
  Highlighter,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Minus,
  MousePointer2,
  PanelLeft,
  PenLine,
  Plus,
  Redo2,
  Search,
  Send,
  Shapes,
  Signature,
  Square,
  Stamp,
  Trash2,
  Type,
  Undo2,
  X,
  CopyPlus,
  SquareDashed,
  Slash,
  MoreHorizontal,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AiBadge, Sparkle } from "@/components/site/ai-badge";
import { ToolIcon } from "@/components/site/tool-icon";
import { compressPdf, friendlyError } from "@/components/tools/scanner/pdf";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Input } from "@/components/ui/field";
import { LensLoader } from "@/components/ui/lens-loader";
import { deliverResult, downloadBlob } from "@/lib/client/files";
import { haptic } from "@/lib/client/haptics";
import { saveLocalFile } from "@/lib/client/local-store";
import { cn } from "@/lib/utils/cn";
import { formatBytes } from "@/lib/utils/format";
import { DocViewer, type ReadDoc } from "./doc-viewer";
import {
  blankPdfBytes,
  closeSource,
  exportPdf,
  imageToPdfBytes,
  makeStamp,
  measureTextBox,
  openSource,
  pageRot,
  pagesOf,
  pageText,
  readFormFields,
  searchDoc,
  textToPdfBytes,
  uid,
  type FieldValue,
  type FormField,
  type MadeImage,
  type SearchHit,
  type Source,
} from "./engine";
import { baseToDisplay, chunkPages, detectKind, displaySize, displayToBase, mailtoLink, outputName, parsePageRanges, parseRangeGroups, type Pt } from "./logic";
import {
  addAnnot,
  commit,
  deletePages,
  duplicatePage,
  initHistory,
  insertPages,
  movePage,
  redo,
  removeAnnot,
  replace,
  resizeAnnot,
  rotatePages,
  translateAnnot,
  undo,
  updateAnnot,
  type Annot,
  type History,
  type TextAnnot,
  type Tool,
} from "./model";
import { consumeLaunchFiles } from "./open-with";
import { centreFromTopLeft, PageView, textEditorBox, type PageHandlers, type ToolOptions } from "./page-view";
import { AiPanel, FormsPanel, PagesPanel, SendPanel, Thumbnails, type PageActions } from "./panels";
import { htmlToText, markdownToHtml, sanitizeHtml } from "./sanitize";
import { Sheet } from "./sheet";
import { SignSheet } from "./sign-sheet";

type Panel = "pages" | "forms" | "ai" | "send";
type Fit = "width" | "page" | null;

/** Ink colours are document content (what ends up in the PDF), not UI styling. */
const INKS = ["#111114", "#1a3fb8", "#c8102e", "#0f8a5f", "#f2a900", "#7b3fe4"];
const HIGHLIGHTS = ["#ffe14d", "#7cf29a", "#7fd4ff", "#ff9ecb"];
const STAMPS = ["APPROVED", "PAID", "RECEIVED", "DRAFT", "CONFIDENTIAL", "COPY"];

const TOOL_META: Record<Tool, { label: string; icon: ReactNode; key?: string }> = {
  hand: { label: "Scroll", icon: <Hand className="h-5 w-5" />, key: "H" },
  select: { label: "Select & move", icon: <MousePointer2 className="h-5 w-5" />, key: "V" },
  pen: { label: "Pen", icon: <PenLine className="h-5 w-5" />, key: "P" },
  highlighter: { label: "Highlighter", icon: <Highlighter className="h-5 w-5" />, key: "M" },
  text: { label: "Text", icon: <Type className="h-5 w-5" />, key: "T" },
  rect: { label: "Rectangle", icon: <Square className="h-5 w-5" />, key: "R" },
  ellipse: { label: "Ellipse", icon: <Circle className="h-5 w-5" />, key: "O" },
  arrow: { label: "Arrow", icon: <ArrowUpRight className="h-5 w-5" />, key: "A" },
  line: { label: "Line", icon: <Slash className="h-5 w-5" />, key: "L" },
  whiteout: { label: "Whiteout", icon: <Eraser className="h-5 w-5" />, key: "W" },
  redact: { label: "Redact", icon: <SquareDashed className="h-5 w-5" />, key: "X" },
  image: { label: "Image", icon: <ImagePlus className="h-5 w-5" /> },
  sign: { label: "Sign", icon: <Signature className="h-5 w-5" />, key: "S" },
  date: { label: "Date", icon: <CalendarDays className="h-5 w-5" /> },
};
const KEY_TOOLS = Object.fromEntries(Object.entries(TOOL_META).filter(([, m]) => m.key).map(([t, m]) => [m.key!.toLowerCase(), t as Tool]));

interface FormsState {
  src: string;
  fields: FormField[];
  values: Record<string, FieldValue>;
  flatten: boolean;
  dirty: boolean;
}
interface Editing {
  pageId: string;
  id: string;
  text: string;
  isNew: boolean;
  /** Top-left of the box in base space (stays put while typing). */
  topLeft: Pt;
}

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
};

/** PDF Studio: viewer, annotator, signer, form filler and page organiser — fully on-device. */
export function PdfStudio() {
  const sources = useRef(new Map<string, Source>());
  const [srcMap, setSrcMap] = useState<Map<string, Source>>(() => new Map());
  const [docName, setDocName] = useState<string | null>(null);
  const [history, setHistory] = useState<History>(() => initHistory());
  const [tool, setTool] = useState<Tool>("hand");
  const [opts, setOpts] = useState<ToolOptions>({ color: INKS[0], width: 2, textSize: 14 });
  const [hlColor, setHlColor] = useState(HIGHLIGHTS[0]);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<Fit>("width");
  const [current, setCurrent] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ pageId: string; id: string } | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [thumbs, setThumbs] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [readDoc, setReadDoc] = useState<ReadDoc | null>(null);
  const [forms, setForms] = useState<FormsState | null>(null);
  const [signOpen, setSignOpen] = useState(false);
  const [stampOpen, setStampOpen] = useState(false);
  const [shapesOpen, setShapesOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [search, setSearch] = useState<{ open: boolean; q: string; hits: SearchHit[]; i: number; running: boolean }>({ open: false, q: "", hits: [], i: 0, running: false });
  const [wide, setWide] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const gestureStart = useRef<History["present"] | null>(null);
  const blankCache = useRef(new Map<string, Source>());

  const doc = history.present;
  const pages = doc.pages;
  const open = docName !== null;
  const dirty = history.past.length > 0 || !!forms?.dirty;
  const currentIndex = Math.max(0, pages.findIndex((p) => p.id === current));
  const currentRef = pages[currentIndex];
  const canShareFiles = typeof navigator !== "undefined" && typeof navigator.canShare === "function";

  const bump = () => setSrcMap(new Map(sources.current));
  const addSource = (s: Source) => {
    sources.current.set(s.id, s);
    bump();
    return s;
  };

  // ───────── Opening files ─────────

  const resetDoc = useCallback(() => {
    for (const s of sources.current.values()) void closeSource(s);
    sources.current.clear();
    blankCache.current.clear();
    setHistory(initHistory());
    setDocName(null);
    setForms(null);
    setSelected(null);
    setEditing(null);
    setCurrent(null);
    setSearch({ open: false, q: "", hits: [], i: 0, running: false });
    bump();
  }, []);

  /** PDF bytes for any supported file (images become a page; text/Word get laid out). */
  const toPdfSource = async (f: File): Promise<Source | null> => {
    const kind = detectKind(f.name, f.type);
    if (kind === "pdf") return openSource(new Uint8Array(await f.arrayBuffer()), f.name);
    if (kind === "image") return openSource(await imageToPdfBytes(f), f.name);
    return null;
  };

  const openFiles = async (files: File[]) => {
    if (!files.length) return;
    const [first, ...rest] = files;
    const kind = detectKind(first.name, first.type);
    if (kind === "unknown") {
      toast.error("Deftly can't open that kind of file yet", { description: "Try a PDF, a Word document (.docx), text, Markdown or a photo." });
      return;
    }
    if (open && !rest.length && (kind === "pdf" || kind === "image")) return void addFiles(files);
    setOpening(true);
    try {
      if (kind === "docx" || kind === "text" || kind === "markdown") {
        const html =
          kind === "docx"
            ? sanitizeHtml((await (await import("mammoth")).convertToHtml({ arrayBuffer: await first.arrayBuffer() })).value)
            : kind === "markdown"
              ? markdownToHtml(await first.text())
              : `<pre>${sanitizeHtml((await first.text()).replace(/&/g, "&amp;").replace(/</g, "&lt;"))}</pre>`;
        setReadDoc({ name: first.name, html, text: htmlToText(html) });
        haptic("success");
        return;
      }
      if (open && dirty && !window.confirm("Open a new file? Changes you haven't saved will be lost.")) return;
      resetDoc();
      const src = await toPdfSource(first);
      if (!src) return;
      addSource(src);
      let refs = pagesOf(src);
      for (const f of rest) {
        const s = await toPdfSource(f).catch(() => null);
        if (s) refs = [...refs, ...pagesOf(addSource(s))];
      }
      setHistory(initHistory({ pages: refs, annots: {} }));
      setDocName(first.name);
      setCurrent(refs[0]?.id ?? null);
      setFit("width");
      setTool("hand");
      haptic("success");
      if (kind === "pdf") {
        readFormFields(src.bytes)
          .then(({ fields, values }) => {
            if (!fields.length) return;
            setForms({ src: src.id, fields, values, flatten: false, dirty: false });
            toast.message("This PDF has a form", { description: `${fields.length} field${fields.length === 1 ? "" : "s"} you can fill — open Fill form.`, action: { label: "Fill form", onClick: () => setPanel("forms") } });
          })
          .catch(() => undefined);
      }
    } catch (e) {
      haptic("error");
      toast.error(friendlyError(e, "That file couldn't be opened"));
    } finally {
      setOpening(false);
    }
  };

  const addFiles = async (files: File[]) => {
    setBusy("Adding pages…");
    try {
      let added = 0;
      let at = currentIndex;
      for (const f of files) {
        const s = await toPdfSource(f);
        if (!s) {
          toast.error(`Skipped ${f.name} — only PDFs and images can be merged.`);
          continue;
        }
        addSource(s);
        const refs = pagesOf(s);
        const where = at;
        setHistory((h) => commit(h, (d) => insertPages(d, where, refs)));
        at += refs.length;
        added += refs.length;
      }
      if (added) {
        haptic("success");
        toast.success(`Added ${added} page${added === 1 ? "" : "s"}`);
      }
    } catch (e) {
      toast.error(friendlyError(e, "Couldn't add that file."));
    } finally {
      setBusy(null);
    }
  };

  // "Open with Deftly" (PWA file handler) and files shared to the app (share target) — both stay on-device.
  useEffect(() => {
    return consumeLaunchFiles((files) => void openFilesRef.current(files));
  }, []);
  const openFilesRef = useRef(openFiles);
  useEffect(() => {
    openFilesRef.current = openFiles;
  });

  // Paste a PDF / image / document anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        void openFilesRef.current(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  // Workspace is full-screen: lock page scroll and warn before losing work.
  useEffect(() => {
    if (!open && !readDoc) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, readDoc]);
  useEffect(() => {
    if (!dirty) return;
    const fn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", fn);
    return () => window.removeEventListener("beforeunload", fn);
  }, [dirty]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => {
      setWide(mq.matches);
      if (!mq.matches) setThumbs(false);
    };
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // ───────── Zoom ─────────

  const maxDisplay = useMemo(() => {
    let w = 1;
    let h = 1;
    for (const p of pages) {
      const s = srcMap.get(p.src);
      if (!s) continue;
      const info = s.pages[p.index];
      const d = displaySize(info.w, info.h, pageRot(info, p));
      w = Math.max(w, d.w);
      h = Math.max(h, d.h);
    }
    return { w, h };
  }, [pages, srcMap]);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !fit) return;
    const compute = () => {
      const pad = el.clientWidth < 640 ? 16 : 48;
      const zw = (el.clientWidth - pad) / maxDisplay.w;
      const zh = (el.clientHeight - 32) / maxDisplay.h;
      setZoom(Math.max(0.2, Math.min(4, fit === "width" ? zw : Math.min(zw, zh))));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit, maxDisplay, open, panel, thumbs]);

  const zoomBy = (k: number) => {
    setFit(null);
    setZoom((z) => Math.max(0.2, Math.min(5, Math.round(z * k * 100) / 100)));
  };

  const jumpTo = useCallback((id: string, smooth = true) => {
    setCurrent(id);
    scroller.current?.querySelector(`[data-page-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }, []);

  // ───────── Annotation handlers ─────────

  const pageInfo = (pageId: string) => {
    const ref = history.present.pages.find((p) => p.id === pageId);
    const src = ref && sources.current.get(ref.src);
    return ref && src ? { ref, info: src.pages[ref.index], rot: pageRot(src.pages[ref.index], ref) } : null;
  };
  const pageInfoRef = useRef(pageInfo);
  useEffect(() => {
    pageInfoRef.current = pageInfo;
  });

  const handlers = useMemo<PageHandlers>(
    () => ({
      onAdd: (pageId, a) => {
        haptic("tick");
        setHistory((h) => commit(h, (d) => addAnnot(d, pageId, a)));
      },
      onSelect: (sel) => setSelected(sel),
      onGestureStart: () => {
        setHistory((h) => {
          gestureStart.current = h.present;
          return h;
        });
      },
      onGestureMove: (pageId, id, kind, dx, dy) =>
        setHistory((h) => replace(h, (d) => updateAnnot(d, pageId, id, (a) => (kind === "move" ? translateAnnot(a, dx, dy) : resizeAnnot(a, dx, dy))))),
      onGestureEnd: () => {
        const start = gestureStart.current;
        gestureStart.current = null;
        setHistory((h) => (!start || h.present === start ? h : { past: [...h.past.slice(-99), start], present: h.present, future: [] }));
      },
      onNewText: (pageId, p) => {
        setSelected(null);
        setEditing({ pageId, id: uid("t"), text: "", isNew: true, topLeft: p });
      },
      onEditText: (pageId, id) => {
        const pi = pageInfoRef.current(pageId);
        setHistory((h) => {
          const a = h.present.annots[pageId]?.find((x) => x.id === id);
          if (a?.kind === "text" && pi) {
            const c = baseToDisplay(a.c, pi.info.w, pi.info.h, pi.rot);
            const topLeft = displayToBase({ x: c.x - a.w / 2, y: c.y - a.h / 2 }, pi.info.w, pi.info.h, pi.rot);
            setEditing({ pageId, id, text: a.text, isNew: false, topLeft });
            setSelected(null);
          }
          return h;
        });
      },
      onVisible: (pageId) => setCurrent(pageId),
    }),
    [],
  );

  const commitText = (ed: Editing | null = editing) => {
    if (!ed) return;
    setEditing(null);
    const pi = pageInfo(ed.pageId);
    if (!pi) return;
    const text = ed.text.replace(/\s+$/g, "");
    const existing = doc.annots[ed.pageId]?.find((a) => a.id === ed.id) as TextAnnot | undefined;
    if (!text.trim()) {
      if (existing) setHistory((h) => commit(h, (d) => removeAnnot(d, ed.pageId, ed.id)));
      return;
    }
    const size = existing?.size ?? opts.textSize;
    const bold = existing?.bold;
    const box = measureTextBox(text, size, bold);
    const c = centreFromTopLeft(ed.topLeft, box.w, box.h, pi.info, pi.rot);
    if (existing) {
      if (existing.text === text) return;
      setHistory((h) => commit(h, (d) => updateAnnot(d, ed.pageId, ed.id, (a) => ({ ...(a as TextAnnot), text, w: box.w, h: box.h, c }))));
    } else {
      const a: TextAnnot = { id: ed.id, kind: "text", c, w: box.w, h: box.h, rot: pi.rot, text, color: opts.color, size };
      setHistory((h) => commit(h, (d) => addAnnot(d, ed.pageId, a)));
    }
    haptic("tick");
  };

  /** Puts an image (signature, stamp, photo) in the middle of the current page, selected so it can be moved. */
  const placeImage = (img: MadeImage, widthPt: number, mime: "image/png" | "image/jpeg" = "image/png", label?: string) => {
    const ref = currentRef;
    const pi = ref && pageInfo(ref.id);
    if (!ref || !pi) return;
    const d = displaySize(pi.info.w, pi.info.h, pi.rot);
    const w = Math.min(widthPt, d.w * 0.7);
    const h = (w * img.height) / Math.max(1, img.width);
    const c = displayToBase({ x: d.w / 2, y: d.h * 0.62 }, pi.info.w, pi.info.h, pi.rot);
    const a: Annot = { id: uid("i"), kind: "image", c, w, h, rot: pi.rot, src: img.url, mime, label };
    setHistory((hh) => commit(hh, (dd) => addAnnot(dd, ref.id, a)));
    setSelected({ pageId: ref.id, id: a.id });
    setTool("select");
    haptic("success");
    toast.message("Drag to place it, use the corner to resize", { duration: 2500 });
  };

  const placeDate = () => {
    const ref = currentRef;
    const pi = ref && pageInfo(ref.id);
    if (!ref || !pi) return;
    const text = new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date());
    const box = measureTextBox(text, opts.textSize);
    const d = displaySize(pi.info.w, pi.info.h, pi.rot);
    const c = displayToBase({ x: d.w / 2, y: d.h * 0.7 }, pi.info.w, pi.info.h, pi.rot);
    const a: TextAnnot = { id: uid("t"), kind: "text", c, w: box.w, h: box.h, rot: pi.rot, text, color: opts.color, size: opts.textSize };
    setHistory((h) => commit(h, (dd) => addAnnot(dd, ref.id, a)));
    setSelected({ pageId: ref.id, id: a.id });
    setTool("select");
    haptic("tick");
  };

  const pickTool = (t: Tool) => {
    if (editing) commitText();
    haptic("tick");
    if (t === "sign") return setSignOpen(true);
    if (t === "image") return imageInput.current?.click();
    if (t === "date") return placeDate();
    setTool(t);
    if (t !== "select") setSelected(null);
  };

  const deleteSelected = () => {
    if (!selected) return;
    setHistory((h) => commit(h, (d) => removeAnnot(d, selected.pageId, selected.id)));
    setSelected(null);
    haptic("tick");
  };
  const duplicateSelected = () => {
    if (!selected) return;
    const a = doc.annots[selected.pageId]?.find((x) => x.id === selected.id);
    if (!a) return;
    const copy = { ...translateAnnot(a, 12, 12), id: uid("a") };
    setHistory((h) => commit(h, (d) => addAnnot(d, selected.pageId, copy)));
    setSelected({ pageId: selected.pageId, id: copy.id });
  };

  // ───────── Export & sharing ─────────

  const fileName = docName ? outputName(docName, dirty ? "edited" : "", "pdf") : "document.pdf";

  const build = async (only?: string[]): Promise<Blob> => {
    if (editing) commitText();
    const bytes = await exportPdf(history.present, sources.current, {
      only,
      forms: forms ? { src: forms.src, fields: forms.fields, values: forms.values, flatten: forms.flatten, dirty: forms.dirty } : undefined,
    });
    return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
  };

  const withBusy = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      haptic("error");
      toast.error(friendlyError(e, "Couldn't save the PDF"));
    } finally {
      setBusy(null);
    }
  };

  const download = () => withBusy("Saving your PDF…", async () => void (await deliverResult(await build(), fileName, "pdf-editor")));
  const share = () =>
    withBusy("Preparing to share…", async () => {
      const blob = await build();
      const file = new File([blob], fileName, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: fileName });
          haptic("success");
          toast.success("Shared", { description: "Sent straight from your device — nothing was uploaded to Deftly." });
        } catch (e) {
          if ((e as Error).name !== "AbortError") throw e;
        }
      } else {
        downloadBlob(blob, fileName);
        toast.message("This browser can't share files directly", { description: "We downloaded it instead — attach it in any app." });
      }
    });
  const email = () =>
    withBusy("Preparing your email…", async () => {
      downloadBlob(await build(), fileName);
      toast.message("Attach the PDF we just downloaded", { description: "Your mail app is opening. Deftly never uploads your file." });
      window.location.href = mailtoLink(fileName);
    });
  const keep = () =>
    withBusy("Keeping a copy in this browser…", async () => {
      const ok = await saveLocalFile(await build(), fileName, "pdf-editor", { pages: pages.length });
      if (ok) toast.success("Kept in this browser", { description: "Find it in My files. Clearing browser data removes it." });
      else toast.error("Couldn't keep it — your browser storage may be full.");
    });

  const pageActions: PageActions = {
    rotate: (delta) => currentRef && setHistory((h) => commit(h, (d) => rotatePages(d, [currentRef.id], delta))),
    duplicate: () => currentRef && setHistory((h) => commit(h, (d) => duplicatePage(d, currentRef.id, () => uid("p")))),
    remove: () => {
      if (!currentRef || pages.length <= 1) return;
      const next = pages[currentIndex + 1] ?? pages[currentIndex - 1];
      setHistory((h) => commit(h, (d) => deletePages(d, [currentRef.id])));
      setCurrent(next?.id ?? null);
      toast.message("Page deleted", { action: { label: "Undo", onClick: () => setHistory((h) => undo(h)) } });
    },
    insertBlank: () =>
      void withBusy("Adding a page…", async () => {
        const pi = currentRef && pageInfo(currentRef.id);
        const w = pi?.info.w ?? 595.28;
        const h = pi?.info.h ?? 841.89;
        const key = `${Math.round(w)}x${Math.round(h)}`;
        let s = blankCache.current.get(key);
        if (!s) {
          s = addSource(await openSource(await blankPdfBytes(w, h), "Blank page"));
          blankCache.current.set(key, s);
        }
        const ref = { ...pagesOf(s)[0], rotate: currentRef?.rotate ?? 0 };
        setHistory((hh) => commit(hh, (d) => insertPages(d, currentIndex, [ref])));
        setCurrent(ref.id);
      }),
    addFiles: (fs) => void addFiles(fs),
    moveCurrent: (delta) => currentRef && setHistory((h) => commit(h, (d) => movePage(d, currentIndex, currentIndex + delta))),
    extract: (ranges) => {
      const r = parsePageRanges(ranges, pages.length);
      if (r.error) return void toast.error(r.error);
      void withBusy("Extracting pages…", async () => {
        const ids = r.pages.map((i) => pages[i].id);
        // Keep the order the user typed.
        const ordered = { ...history.present, pages: ids.map((id) => pages.find((p) => p.id === id)!) };
        const bytes = await exportPdf(ordered, sources.current, { forms: forms ?? undefined });
        await deliverResult(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), outputName(docName ?? "document", `pages-${ranges.replace(/[^\d,-]+/g, "").replace(/,/g, "_") || "selection"}`), "pdf-editor");
      });
    },
    split: (ranges, every) => {
      const groups = every ? { groups: chunkPages(pages.length, every), error: null } : parseRangeGroups(ranges, pages.length);
      if (groups.error) return void toast.error(groups.error);
      if (groups.groups.length > 200) return void toast.error("That would make more than 200 files — try bigger chunks.");
      void withBusy("Splitting…", async () => {
        const { zipSync } = await import("fflate");
        const files: Record<string, Uint8Array> = {};
        for (const [k, g] of groups.groups.entries()) {
          const part = { ...history.present, pages: g.map((i) => pages[i]) };
          files[outputName(docName ?? "document", `part-${String(k + 1).padStart(2, "0")}`)] = await exportPdf(part, sources.current, { forms: forms ?? undefined });
        }
        const zip = zipSync(Object.fromEntries(Object.entries(files).map(([n, b]) => [n, [b, { level: 0 }] as [Uint8Array, { level: 0 }]])));
        await deliverResult(new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }), outputName(docName ?? "document", "split", "zip"), "pdf-editor");
      });
    },
    compress: (strong) =>
      void withBusy(strong ? "Compressing (pages become images)…" : "Re-saving compactly…", async () => {
        const before = await build();
        const after = strong ? await compressPdf(before, { quality: 0.62, dpi: 130 }) : before;
        const original = sources.current.get(pages[0]?.src ?? "")?.bytes.length ?? before.size;
        await deliverResult(after, outputName(docName ?? "document", "compressed"), "pdf-editor");
        toast.message(`${formatBytes(original)} → ${formatBytes(after.size)}`, { description: after.size >= original ? "This PDF was already compact." : "Smaller and ready to send." });
      }),
  };

  // ───────── AI text helpers ─────────

  const getDocText = async () => {
    const parts: string[] = [];
    for (const [i, p] of pages.entries()) {
      const s = sources.current.get(p.src);
      if (s) parts.push(`[Page ${i + 1}]\n${await pageText(s, p.index)}`);
    }
    return parts.join("\n\n");
  };
  const getPageText = async () => {
    const s = currentRef && sources.current.get(currentRef.src);
    return s ? pageText(s, currentRef.index) : "";
  };

  // ───────── Search ─────────

  const runSearch = async (q: string) => {
    setSearch((s) => ({ ...s, q, running: true }));
    const hits = await searchDoc(pages, sources.current, q);
    setSearch((s) => ({ ...s, hits, i: 0, running: false }));
    if (hits[0]) jumpTo(hits[0].pageId);
    else if (q.trim()) toast.message(`No matches for “${q.trim()}”`);
  };
  const stepSearch = (delta: number) =>
    setSearch((s) => {
      if (!s.hits.length) return s;
      const i = (s.i + delta + s.hits.length) % s.hits.length;
      jumpTo(s.hits[i].pageId);
      return { ...s, i };
    });
  const hitsByPage = useMemo(() => {
    const m = new Map<string, SearchHit["rects"]>();
    for (const h of search.hits) m.set(h.pageId, [...(m.get(h.pageId) ?? []), ...h.rects]);
    return m;
  }, [search.hits]);
  const activeHit = search.hits[search.i]?.rects[0] ?? null;

  // ───────── Keyboard shortcuts (desktop) ─────────

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    keyRef.current = (e: KeyboardEvent) => {
      if (!open || signOpen || stampOpen) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "f") {
        e.preventDefault();
        setSearch((s) => ({ ...s, open: true }));
        requestAnimationFrame(() => document.getElementById("studio-search")?.focus());
        return;
      }
      if (mod && k === "s") {
        e.preventDefault();
        void download();
        return;
      }
      if (isTyping(e.target)) return;
      if (mod && k === "z") {
        e.preventDefault();
        setHistory((h) => (e.shiftKey ? redo(h) : undo(h)));
        setSelected(null);
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        setHistory((h) => redo(h));
        return;
      }
      if (mod && k === "d" && selected) {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (mod && (k === "=" || k === "+")) return void (e.preventDefault(), zoomBy(1.2));
      if (mod && k === "-") return void (e.preventDefault(), zoomBy(1 / 1.2));
      if (mod && k === "0") return void (e.preventDefault(), setFit("width"));
      if (mod || e.altKey) return;
      if ((k === "delete" || k === "backspace") && selected) return void (e.preventDefault(), deleteSelected());
      if (k === "escape") {
        setSelected(null);
        setSearch((s) => ({ ...s, open: false, hits: [] }));
        return;
      }
      if (k === "pagedown" || (k === "arrowright" && tool === "hand")) {
        const n = pages[currentIndex + 1];
        if (n) (e.preventDefault(), jumpTo(n.id));
        return;
      }
      if (k === "pageup" || (k === "arrowleft" && tool === "hand")) {
        const n = pages[currentIndex - 1];
        if (n) (e.preventDefault(), jumpTo(n.id));
        return;
      }
      if (selected && k.startsWith("arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = k === "arrowleft" ? -step : k === "arrowright" ? step : 0;
        const dy = k === "arrowup" ? -step : k === "arrowdown" ? step : 0;
        setHistory((h) => commit(h, (d) => updateAnnot(d, selected.pageId, selected.id, (a) => translateAnnot(a, dx, dy))));
        return;
      }
      const t = KEY_TOOLS[k];
      if (t) pickTool(t);
    };
  });
  useEffect(() => {
    const fn = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);

  const close = () => {
    if (dirty && !window.confirm("Close this PDF? Changes you haven't saved will be lost.")) return;
    resetDoc();
  };

  const selectedAnnot = selected ? doc.annots[selected.pageId]?.find((a) => a.id === selected.id) : null;

  // ───────── Render ─────────

  if (readDoc) {
    return (
      <DocViewer
        doc={readDoc}
        busy={opening}
        onClose={() => setReadDoc(null)}
        onToPdf={async () => {
          setOpening(true);
          try {
            const bytes = await textToPdfBytes(readDoc.text);
            const name = outputName(readDoc.name, "", "pdf");
            setReadDoc(null);
            await openFiles([new File([bytes as Uint8Array<ArrayBuffer>], name, { type: "application/pdf" })]);
          } catch (e) {
            toast.error(friendlyError(e, "Couldn't turn this into a PDF."));
          } finally {
            setOpening(false);
          }
        }}
      />
    );
  }

  if (!open) return <EmptyState onFiles={openFiles} opening={opening} />;

  const panelBody =
    panel === "pages" ? (
      <PagesPanel pageNumber={currentIndex + 1} pageCount={pages.length} actions={pageActions} busy={!!busy} />
    ) : panel === "forms" ? (
      <FormsPanel
        fields={forms?.fields ?? []}
        values={forms?.values ?? {}}
        flatten={forms?.flatten ?? false}
        onFlatten={(v) => setForms((f) => (f ? { ...f, flatten: v } : f))}
        onChange={(name, v) => setForms((f) => (f ? { ...f, values: { ...f.values, [name]: v }, dirty: true } : f))}
      />
    ) : panel === "ai" ? (
      <AiPanel docName={docName ?? "document.pdf"} getDocText={getDocText} getPageText={getPageText} pageNumber={currentIndex + 1} />
    ) : panel === "send" ? (
      <SendPanel onDownload={download} onShare={share} onEmail={email} onKeep={keep} busy={!!busy} canShare={canShareFiles} />
    ) : null;
  const panelTitle: Record<Panel, ReactNode> = {
    pages: "Pages",
    forms: "Fill form",
    ai: (
      <span className="inline-flex items-center gap-2">
        AI for this PDF <AiBadge />
      </span>
    ),
    send: "Send it back",
  };

  const editingAnnot: TextAnnot | null =
    editing && !editing.isNew ? ((doc.annots[editing.pageId]?.find((a) => a.id === editing.id) as TextAnnot | undefined) ?? null) : null;

  const options = (
    <ToolOptionsBar
      tool={tool}
      opts={opts}
      setOpts={setOpts}
      hlColor={hlColor}
      setHlColor={setHlColor}
      selected={!!selectedAnnot}
      onDelete={deleteSelected}
      onDuplicate={duplicateSelected}
      onEditText={selectedAnnot?.kind === "text" && selected ? () => handlers.onEditText(selected.pageId, selected.id) : undefined}
    />
  );

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-paper" data-testid="pdf-studio">
      {/* ── Top bar ── */}
      <header className="flex items-center gap-1 border-b border-line bg-surface px-2 py-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] sm:gap-2 sm:px-3">
        <IconBtn label="Close" onClick={close}>
          <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" />
        </IconBtn>
        <IconBtn label={thumbs ? "Hide pages" : "Show pages"} onClick={() => setThumbs((v) => !v)} active={thumbs} className="hidden sm:grid">
          <PanelLeft className="h-5 w-5" />
        </IconBtn>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate text-sm font-semibold text-ink" title={docName ?? ""}>
            {docName}
          </p>
          <p className="text-xs tabular-nums text-ink-3">
            Page {currentIndex + 1} of {pages.length}
            {dirty && <span className="ms-1.5 text-accent">· edited</span>}
          </p>
        </div>
        <IconBtn label="Undo (Ctrl+Z)" onClick={() => setHistory(undo)} disabled={!history.past.length}>
          <Undo2 className="h-5 w-5" />
        </IconBtn>
        <IconBtn label="Redo (Ctrl+Shift+Z)" onClick={() => setHistory(redo)} disabled={!history.future.length}>
          <Redo2 className="h-5 w-5" />
        </IconBtn>
        <div className="hidden items-center md:flex">
          <IconBtn label="Zoom out (Ctrl −)" onClick={() => zoomBy(1 / 1.2)}>
            <Minus className="h-4 w-4" />
          </IconBtn>
          <button type="button" onClick={() => setFit(fit === "width" ? "page" : "width")} className="h-9 min-w-14 rounded-full px-2 text-xs font-semibold tabular-nums text-ink-2 hover:bg-surface-2" title="Fit width / fit page (Ctrl 0)">
            {Math.round(zoom * 100)}%
          </button>
          <IconBtn label="Zoom in (Ctrl +)" onClick={() => zoomBy(1.2)}>
            <Plus className="h-4 w-4" />
          </IconBtn>
        </div>
        <IconBtn label="Search (Ctrl+F)" onClick={() => setSearch((s) => ({ ...s, open: !s.open }))} active={search.open}>
          <Search className="h-5 w-5" />
        </IconBtn>
        <div className="hidden items-center gap-1 lg:flex">
          <PanelTab label="Pages" icon={<LayoutGrid className="h-4 w-4" />} active={panel === "pages"} onClick={() => setPanel(panel === "pages" ? null : "pages")} />
          <PanelTab label="Fill form" icon={<FormInput className="h-4 w-4" />} active={panel === "forms"} onClick={() => setPanel(panel === "forms" ? null : "forms")} dot={!!forms?.fields.length} />
          <PanelTab label="AI" icon={<Sparkle className="h-4 w-4 text-accent" />} active={panel === "ai"} onClick={() => setPanel(panel === "ai" ? null : "ai")} />
        </div>
        <Button size="sm" variant="secondary" onClick={() => setPanel(panel === "send" ? null : "send")} className="hidden sm:inline-flex" data-testid="studio-send-open">
          <Send className="h-4 w-4" /> Send
        </Button>
        <Button size="sm" onClick={download} disabled={!!busy} data-testid="studio-save">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          <span className="hidden sm:inline">Save</span>
        </Button>
      </header>

      {/* ── Desktop tool bar ── */}
      <div className="hidden items-center gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-1.5 sm:flex">
        {(["hand", "select"] as Tool[]).map((t) => (
          <ToolBtn key={t} t={t} active={tool === t} onClick={() => pickTool(t)} />
        ))}
        <Divider />
        {(["pen", "highlighter", "text"] as Tool[]).map((t) => (
          <ToolBtn key={t} t={t} active={tool === t} onClick={() => pickTool(t)} />
        ))}
        <Divider />
        {(["rect", "ellipse", "arrow", "line"] as Tool[]).map((t) => (
          <ToolBtn key={t} t={t} active={tool === t} onClick={() => pickTool(t)} />
        ))}
        <Divider />
        {(["whiteout", "redact"] as Tool[]).map((t) => (
          <ToolBtn key={t} t={t} active={tool === t} onClick={() => pickTool(t)} />
        ))}
        <Divider />
        <ToolBtn t="image" active={false} onClick={() => pickTool("image")} />
        <IconBtn label="Stamp" onClick={() => setStampOpen(true)}>
          <Stamp className="h-5 w-5" />
        </IconBtn>
        <ToolBtn t="date" active={false} onClick={() => pickTool("date")} />
        <Button size="sm" variant="secondary" className="ms-1" onClick={() => pickTool("sign")} data-testid="studio-sign">
          <Signature className="h-4 w-4" /> Sign
        </Button>
        <div className="ms-auto">{options}</div>
      </div>

      {/* Mobile option strip */}
      {tool !== "hand" && <div className="border-b border-line bg-surface px-2 py-1 sm:hidden">{options}</div>}

      {search.open && (
        <form
          className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(search.q);
          }}
        >
          <Search className="h-4 w-4 shrink-0 text-ink-3" />
          <Input
            id="studio-search"
            value={search.q}
            onChange={(e) => setSearch((s) => ({ ...s, q: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && search.hits.length && !search.running && e.currentTarget.value === search.q) {
                e.preventDefault();
                stepSearch(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder="Find in document"
            aria-label="Find in document"
            className="h-9"
            autoFocus
            data-testid="studio-search"
          />
          <span className="shrink-0 text-xs tabular-nums text-ink-3">{search.running ? "…" : search.hits.length ? `${search.i + 1}/${search.hits.length}` : ""}</span>
          <IconBtn label="Previous match" onClick={() => stepSearch(-1)} disabled={!search.hits.length}>
            <ChevronUp className="h-4 w-4" />
          </IconBtn>
          <IconBtn label="Next match" onClick={() => stepSearch(1)} disabled={!search.hits.length}>
            <ChevronDown className="h-4 w-4" />
          </IconBtn>
          <IconBtn label="Close search" onClick={() => setSearch({ open: false, q: "", hits: [], i: 0, running: false })}>
            <X className="h-4 w-4" />
          </IconBtn>
        </form>
      )}

      <div className="flex min-h-0 flex-1">
        {thumbs && wide && (
          <aside className="w-[132px] shrink-0 border-e border-line bg-surface" aria-label="Page thumbnails">
            <Thumbnails pages={pages} sources={srcMap} current={current} onJump={jumpTo} onMove={(f, t) => setHistory((h) => commit(h, (d) => movePage(d, f, t)))} className="h-full" />
          </aside>
        )}

        <div ref={scroller} className="relative min-w-0 flex-1 overflow-auto overscroll-contain" data-testid="studio-scroller" onPointerDown={(e) => e.target === e.currentTarget && setSelected(null)}>
          <div className="flex min-w-fit flex-col items-center gap-4 px-2 py-4 sm:gap-6 sm:px-6 sm:py-6">
            {pages.map((p, i) => {
              const src = srcMap.get(p.src);
              if (!src) return null;
              const info = src.pages[p.index];
              const rot = pageRot(info, p);
              const ed = editing?.pageId === p.id ? editing : null;
              let editorBox: ReturnType<typeof textEditorBox> | null = null;
              if (ed) {
                const d = baseToDisplay(ed.topLeft, info.w, info.h, rot);
                const size = editingAnnot?.size ?? opts.textSize;
                editorBox = { left: d.x * zoom, top: d.y * zoom, fontSize: size * zoom };
              }
              return (
                <PageView
                  key={p.id}
                  pageRef={p}
                  src={src}
                  zoom={zoom}
                  annots={doc.annots[p.id] ?? []}
                  tool={tool}
                  opts={tool === "highlighter" ? { ...opts, color: hlColor } : opts}
                  selectedId={selected?.pageId === p.id ? selected.id : null}
                  hits={hitsByPage.get(p.id) ?? []}
                  activeHit={search.hits[search.i]?.pageId === p.id ? activeHit : null}
                  editing={ed && editingAnnot ? editingAnnot : null}
                  scroller={scroller}
                  handlers={handlers}
                  number={i + 1}
                >
                  {ed && editorBox && (
                    <textarea
                      autoFocus
                      value={ed.text}
                      dir="auto"
                      onChange={(e) => setEditing({ ...ed, text: e.target.value })}
                      onBlur={() => commitText(ed)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setEditing(null);
                        } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) commitText(ed);
                      }}
                      rows={Math.max(1, ed.text.split("\n").length)}
                      placeholder="Type here"
                      aria-label="Text on page"
                      data-testid="studio-text-input"
                      className="absolute z-10 min-w-24 resize-none overflow-hidden rounded-md bg-surface/80 p-0 leading-[1.3] outline-none ring-2 ring-accent"
                      style={{
                        left: editorBox.left,
                        top: editorBox.top,
                        fontSize: editorBox.fontSize,
                        color: editingAnnot?.color ?? opts.color,
                        padding: (editingAnnot?.size ?? opts.textSize) * 0.3 * zoom,
                        width: `max(6rem, ${Math.max(...ed.text.split("\n").map((l) => l.length), 4) * 0.62 + 1.2}em)`,
                      }}
                    />
                  )}
                </PageView>
              );
            })}
          </div>
          {busy && (
            <div className="pointer-events-none sticky bottom-24 z-20 mx-auto flex w-fit items-center gap-3 rounded-full border border-line bg-surface px-4 py-2 shadow-lg sm:bottom-6" aria-live="polite">
              <LensLoader size={22} label={busy} />
              <span className="text-sm font-medium text-ink">{busy}</span>
            </div>
          )}
        </div>

        {panel && wide && (
          <aside className="w-[360px] shrink-0 overflow-y-auto border-s border-line bg-surface-2 p-4" aria-label={typeof panelTitle[panel] === "string" ? (panelTitle[panel] as string) : "AI"}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-ink">{panelTitle[panel]}</h2>
              <IconBtn label="Close panel" onClick={() => setPanel(null)}>
                <X className="h-4 w-4" />
              </IconBtn>
            </div>
            {panelBody}
          </aside>
        )}
      </div>

      {/* Mobile: page strip + big bottom toolbar */}
      {!wide && thumbs && (
        <div className="border-t border-line bg-surface">
          <Thumbnails pages={pages} sources={srcMap} current={current} onJump={jumpTo} onMove={(f, t) => setHistory((h) => commit(h, (d) => movePage(d, f, t)))} />
        </div>
      )}
      <nav className="grid grid-cols-6 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden" aria-label="Editing tools">
        <BottomBtn label="Scroll" active={tool === "hand"} onClick={() => pickTool("hand")} icon={<Hand className="h-6 w-6" />} />
        <BottomBtn label="Draw" active={tool === "pen" || tool === "highlighter"} onClick={() => pickTool(tool === "pen" ? "highlighter" : "pen")} icon={tool === "highlighter" ? <Highlighter className="h-6 w-6" /> : <PenLine className="h-6 w-6" />} />
        <BottomBtn label="Text" active={tool === "text"} onClick={() => pickTool("text")} icon={<Type className="h-6 w-6" />} />
        <BottomBtn label="Sign" active={false} onClick={() => pickTool("sign")} icon={<Signature className="h-6 w-6" />} />
        <BottomBtn label="Shapes" active={["rect", "ellipse", "arrow", "line", "whiteout", "redact", "select"].includes(tool)} onClick={() => setShapesOpen(true)} icon={<Shapes className="h-6 w-6" />} />
        <BottomBtn label="More" active={false} onClick={() => setMoreOpen(true)} icon={<MoreHorizontal className="h-6 w-6" />} />
      </nav>

      {/* Panels as sheets on smaller screens */}
      <Sheet open={!!panel && !wide} onClose={() => setPanel(null)} title={panel ? panelTitle[panel] : ""} wide>
        {panelBody}
      </Sheet>

      <Sheet open={shapesOpen} onClose={() => setShapesOpen(false)} title="Shapes & covers">
        <div className="grid grid-cols-4 gap-2">
          {(["select", "rect", "ellipse", "arrow", "line", "whiteout", "redact", "highlighter"] as Tool[]).map((t) => (
            <BigChoice
              key={t}
              label={TOOL_META[t].label}
              icon={TOOL_META[t].icon}
              active={tool === t}
              onClick={() => {
                pickTool(t);
                setShapesOpen(false);
              }}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-2">Whiteout covers things up. Redact removes what&apos;s underneath when you save (that page becomes an image).</p>
      </Sheet>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="grid grid-cols-4 gap-2">
          <BigChoice label="Image" icon={<ImagePlus className="h-6 w-6" />} onClick={() => (setMoreOpen(false), pickTool("image"))} />
          <BigChoice label="Stamp" icon={<Stamp className="h-6 w-6" />} onClick={() => (setMoreOpen(false), setStampOpen(true))} />
          <BigChoice label="Date" icon={<CalendarDays className="h-6 w-6" />} onClick={() => (setMoreOpen(false), pickTool("date"))} />
          <BigChoice label="Pages" icon={<LayoutGrid className="h-6 w-6" />} onClick={() => (setMoreOpen(false), setPanel("pages"))} />
          <BigChoice label="Thumbnails" icon={<PanelLeft className="h-6 w-6" />} active={thumbs} onClick={() => (setMoreOpen(false), setThumbs((v) => !v))} />
          <BigChoice label="Fill form" icon={<FormInput className="h-6 w-6" />} onClick={() => (setMoreOpen(false), setPanel("forms"))} />
          <BigChoice label="AI" icon={<Sparkle className="h-6 w-6 text-accent" />} onClick={() => (setMoreOpen(false), setPanel("ai"))} />
          <BigChoice label="Send" icon={<Send className="h-6 w-6" />} onClick={() => (setMoreOpen(false), setPanel("send"))} />
        </div>
        <div className="mt-4 flex items-center justify-center gap-2">
          <IconBtn label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
            <Minus className="h-5 w-5" />
          </IconBtn>
          <button type="button" onClick={() => setFit("width")} className="h-10 rounded-full px-4 text-sm font-semibold tabular-nums text-ink-2 hover:bg-surface-2">
            {Math.round(zoom * 100)}% · Fit
          </button>
          <IconBtn label="Zoom in" onClick={() => zoomBy(1.2)}>
            <Plus className="h-5 w-5" />
          </IconBtn>
        </div>
      </Sheet>

      <SignSheet open={signOpen} onClose={() => setSignOpen(false)} onPick={(img) => placeImage(img, 170, "image/png", "Signature")} />

      <Sheet open={stampOpen} onClose={() => setStampOpen(false)} title="Add a stamp">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {STAMPS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={async () => {
                setStampOpen(false);
                const today = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date());
                placeImage(await makeStamp(s, s === "PAID" || s === "APPROVED" || s === "RECEIVED" ? "#0f8a5f" : "#c8102e", today), 150, "image/png", s);
              }}
              className="h-14 rounded-2xl border border-line bg-surface text-sm font-semibold text-ink transition hover:border-accent/60"
            >
              {s}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink-2">Stamps include today&apos;s date.</p>
      </Sheet>

      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const url = URL.createObjectURL(f);
            const img = await new Promise<HTMLImageElement>((res, rej) => {
              const i = new Image();
              i.onload = () => res(i);
              i.onerror = () => rej(new Error("That image couldn't be opened."));
              i.src = url;
            });
            const jpeg = f.type === "image/jpeg";
            const png = f.type === "image/png";
            if (jpeg || png) placeImage({ blob: f, url, width: img.naturalWidth, height: img.naturalHeight }, 220, jpeg ? "image/jpeg" : "image/png");
            else {
              // Other formats (WebP, GIF…) are re-encoded to PNG for the PDF.
              const c = document.createElement("canvas");
              c.width = img.naturalWidth;
              c.height = img.naturalHeight;
              c.getContext("2d")!.drawImage(img, 0, 0);
              const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read the image."))), "image/png"));
              URL.revokeObjectURL(url);
              placeImage({ blob, url: URL.createObjectURL(blob), width: c.width, height: c.height }, 220);
            }
          } catch (err) {
            toast.error(friendlyError(err, "That image couldn't be opened"));
          }
        }}
      />
    </div>
  );
}

// ───────── Small pieces ─────────

function EmptyState({ onFiles, opening }: { onFiles: (f: File[]) => void; opening: boolean }) {
  if (opening) {
    return (
      <div className="grid min-h-64 place-items-center rounded-[20px] border border-line bg-surface p-8" aria-live="polite">
        <div className="flex flex-col items-center gap-3">
          <LensLoader size={44} label="Opening" />
          <p className="font-semibold text-ink">Opening your file…</p>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-5" data-testid="studio-empty">
      <Dropzone
        accept="application/pdf,.pdf,image/*,.heic,.heif,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,.md,.markdown,text/plain,text/markdown"
        multiple
        onFiles={onFiles}
        testId="studio-dropzone"
        className="min-h-72"
        icon={<ToolIcon id="pdf-editor" size="md" />}
        title="Open a PDF or document"
        subtitle={
          <>
            Tap to choose, drop it here, or paste it. PDFs, Word (.docx), text, Markdown and photos. It opens on <strong>your device</strong> — nothing is uploaded.
          </>
        }
      />
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { icon: <FileText className="h-5 w-5" />, t: "View & search", d: "Thumbnails, zoom, find text" },
          { icon: <Signature className="h-5 w-5" />, t: "Sign & draw", d: "Pen, highlighter, shapes, stamps" },
          { icon: <CopyPlus className="h-5 w-5" />, t: "Pages", d: "Reorder, rotate, merge, split" },
          { icon: <Send className="h-5 w-5" />, t: "Send it back", d: "Share, email or save" },
        ].map((f) => (
          <div key={f.t} className="rounded-2xl border border-line bg-surface p-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-surface-2 text-accent">{f.icon}</span>
            <p className="mt-3 font-semibold text-ink">{f.t}</p>
            <p className="text-sm text-ink-2">{f.d}</p>
          </div>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
        <AiBadge /> Summarise, ask questions and translate pages with AI credits. Install Deftly as an app to open PDFs straight from your files.
      </p>
    </div>
  );
}

function IconBtn({ label, onClick, children, active, disabled, className }: { label: string; onClick: () => void; children: ReactNode; active?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full transition disabled:opacity-35", active ? "bg-accent/10 text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink", className)}
    >
      {children}
    </button>
  );
}

function ToolBtn({ t, active, onClick }: { t: Tool; active: boolean; onClick: () => void }) {
  const m = TOOL_META[t];
  return (
    <IconBtn label={m.key ? `${m.label} (${m.key})` : m.label} onClick={onClick} active={active}>
      {m.icon}
    </IconBtn>
  );
}

const Divider = () => <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line" />;

function PanelTab({ label, icon, active, onClick, dot }: { label: string; icon: ReactNode; active: boolean; onClick: () => void; dot?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("relative flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition", active ? "bg-accent/10 text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink")}
    >
      {icon}
      {label}
      {dot && <span aria-hidden className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" />}
    </button>
  );
}

function BottomBtn({ label, icon, active, onClick }: { label: string; icon: ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={cn("flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition active:scale-95", active ? "text-accent" : "text-ink-2")}>
      <span className={cn("grid h-9 w-12 place-items-center rounded-full transition", active && "bg-accent/12")}>{icon}</span>
      {label}
    </button>
  );
}

function BigChoice({ label, icon, active, onClick }: { label: string; icon: ReactNode; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic("tick");
        onClick();
      }}
      className={cn("flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border text-xs font-semibold transition", active ? "border-accent bg-accent/10 text-accent" : "border-line bg-surface text-ink hover:border-accent/50")}
    >
      {icon}
      {label}
    </button>
  );
}

function ToolOptionsBar({
  tool,
  opts,
  setOpts,
  hlColor,
  setHlColor,
  selected,
  onDelete,
  onDuplicate,
  onEditText,
}: {
  tool: Tool;
  opts: ToolOptions;
  setOpts: (fn: (o: ToolOptions) => ToolOptions) => void;
  hlColor: string;
  setHlColor: (c: string) => void;
  selected: boolean;
  onDelete: () => void;
  onDuplicate: () => void;
  onEditText?: () => void;
}) {
  if (selected && (tool === "select" || tool === "image")) {
    return (
      <div className="flex items-center gap-1">
        {onEditText && (
          <Button size="sm" variant="ghost" onClick={onEditText}>
            <Type className="h-4 w-4" /> Edit text
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDuplicate}>
          <CopyPlus className="h-4 w-4" /> Duplicate
        </Button>
        <Button size="sm" variant="ghost" onClick={onDelete} className="text-danger">
          <Trash2 className="h-4 w-4" /> Delete
        </Button>
      </div>
    );
  }
  const colourTools: Tool[] = ["pen", "text", "rect", "ellipse", "arrow", "line"];
  if (tool === "highlighter") {
    return (
      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Highlighter colour">
        {HIGHLIGHTS.map((c) => (
          <Swatch key={c} color={c} active={hlColor === c} onClick={() => setHlColor(c)} />
        ))}
      </div>
    );
  }
  if (!colourTools.includes(tool)) {
    if (tool === "whiteout" || tool === "redact")
      return <p className="px-2 text-xs text-ink-2">{tool === "redact" ? "Drag over what to remove — it's erased for real on save." : "Drag to cover something up."}</p>;
    if (tool === "select") return <p className="px-2 text-xs text-ink-2">Tap an item to move or resize it.</p>;
    return null;
  }
  return (
    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
      <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Colour">
        {INKS.map((c) => (
          <Swatch key={c} color={c} active={opts.color === c} onClick={() => setOpts((o) => ({ ...o, color: c }))} />
        ))}
      </div>
      {tool === "text" ? (
        <label className="ms-2 flex items-center gap-2 text-xs font-medium text-ink-2">
          Size
          <input type="range" min={8} max={48} value={opts.textSize} onChange={(e) => setOpts((o) => ({ ...o, textSize: Number(e.target.value) }))} className="w-24 accent-[var(--accent)]" aria-label="Text size" />
        </label>
      ) : (
        <label className="ms-2 flex items-center gap-2 text-xs font-medium text-ink-2">
          Width
          <input type="range" min={1} max={12} step={0.5} value={opts.width} onChange={(e) => setOpts((o) => ({ ...o, width: Number(e.target.value) }))} className="w-24 accent-[var(--accent)]" aria-label="Line width" />
        </label>
      )}
    </div>
  );
}

function Swatch({ color, active, onClick }: { color: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={`Colour ${color}`}
      onClick={() => {
        haptic("tick");
        onClick();
      }}
      className={cn("h-8 w-8 shrink-0 rounded-full border-2 transition", active ? "scale-110 border-accent" : "border-line")}
      style={{ background: color }}
    />
  );
}
