import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "scan-multiple-pages-into-one-pdf",
  title: "How to Scan Multiple Pages Into One PDF With Your Phone",
  description:
    "Capture each page with your phone, keep them in order, crop and pick a page size, merge with other PDFs, name the file well, and pull out the text with OCR.",
  category: "pdf",
  tags: ["scanning", "pdf", "documents", "ocr", "phone"],
  published: "2026-12-02",
  emoji: "memo",
  cover: "/blog/scan-multiple-pages-into-one-pdf.webp",
  tools: ["pdf-scanner"],
  body: `A lease, a set of receipts, a signed form, a school worksheet: lots of paperwork is several pages long, and the person asking for it usually wants a single PDF, not a stack of separate photos. Your phone camera is more than good enough for the job. The trick is in the details: getting clean captures, keeping pages in order, choosing a sensible page size, and naming the file so it is easy to find later. This guide walks through the whole process.

## Set up before you start

A few minutes of preparation saves retakes:

- **Light:** Daylight from a window or an evenly lit room works best. Avoid a single overhead lamp that casts your phone's shadow across the page.
- **Background:** Put the paper on a plain, contrasting surface, such as white paper on a dark table, so the edges are easy to see.
- **Flatten the pages:** Unstaple if you can, and smooth out folds. Curled pages photograph with uneven text.
- **Sort the pile:** Put the pages in the order you want them to appear before you begin.

## Capture each page

Open the [Scan & PDF tool](/tools/pdf-scanner) and go to the **Make PDF** tab. On a phone you can use the camera option to snap each page in turn, or add photos you have already taken from your gallery. The tool works in the browser and in the Snapdeft apps for iPhone and Android, and the pages are processed on your device rather than stored on Snapdeft's servers.

For each page:

1. Hold the phone parallel to the paper, directly above it, rather than at an angle.
2. Fill most of the frame with the page while leaving a small margin around the edges.
3. Tap to focus on the text and hold still for a moment.
4. Check the shot for blur, glare or cut-off corners before moving on.

Retaking one page is quick now and much harder later. For more on technique, see the guide on [scanning documents with your phone](/how-to/scan-documents-with-phone).

## Get the order right

Once the pages are in, they appear as thumbnails. Before creating the PDF, check the order carefully:

- **Drag pages** to reorder them, or use the arrow buttons on each page.
- **Rotate** any page that came out sideways or upside down.
- **Remove** duplicates or failed shots.

For double-sided documents, a reliable approach is to capture all the fronts first, then all the backs, and then drag each back into place behind its front. It is slower than alternating, but you are less likely to skip a side.

## Crop and choose a page size

Photos of paper include some of the table around it. Before adding pages, you can crop them in your phone's photo editor, or with the crop tool in Snapdeft's [Image Converter](/tools/image-converter), which offers free-form and fixed-ratio crops. A tight crop makes the finished PDF look much more like a real scan.

When you create the PDF, choose a page size and margins:

| Page size | Use it when |
|---|---|
| A4 | You are outside North America, or the document is for an international recipient |
| Letter | The recipient is in the US or Canada, or will print on Letter paper |
| Fit | You want each page shaped like the photo, such as receipts or ID cards |

Each photo is scaled to fit the page without stretching. **No margin** gives the most scan-like result for cropped pages; a small or normal margin is useful when the photo includes some background, or when the document will be printed and you want a border.

## Merge with other PDFs

Sometimes the scan is only part of what you need to send, such as a signed signature page that belongs at the end of a typed contract. After creating your scanned PDF, use the **Merge** tab in the same tool to combine it with other PDF files, drag the files into order, and save one combined document. The guide on [how to merge PDF files](/how-to/merge-pdf-files) covers this in more detail.

If you already have the pages as image files on a computer, the same Make PDF flow works there too, and [making a PDF from photos](/how-to/make-a-pdf-from-photos) walks through it step by step.

## Name the file so it can be found

The Make PDF tab lets you set a file name before saving. A clear name helps the recipient and your future self. A simple pattern works well:

- **Date first**, in year-month-day order, so files sort chronologically
- **What it is**, in a few words
- **Who or what it relates to**, if relevant

For example, "2026-12-02 Lease agreement signed" or "2026-11 Receipts project travel". Avoid names like "Scan 1" or "document final final", and keep special characters out of file names, since some systems handle them poorly.

## Make the text usable with OCR

A scanned PDF is a set of pictures of text. You can read it, but you cannot search, copy or edit the words. **OCR** (optical character recognition) helps by reading the text from the images so you can reuse it.

The **Read text** tab in the Scan & PDF tool can read English and Arabic text from a scanned PDF or photo directly in your browser. The first time, it downloads language data; after that, it runs on your device. You can then copy the text or save it as a .txt file.

For difficult pages, such as low-contrast scans, mixed languages, or dense layouts, there is also an **AI ✦** option. It uses AI credits, of which you get a few free each day, with more on the Plus and Pro plans. Only the pages you choose are sent to an AI provider to read it, and Snapdeft does not store it. Everything else described here, from capture to merging, is free and unlimited. For more on OCR, see [how to extract text from an image](/how-to/extract-text-from-image).

> Check OCR results against the original, especially numbers, dates and names. Even good OCR can misread a digit, and those are usually the details that matter most.

## Before you send

A final check catches most problems:

1. Open the PDF and page through it from start to finish.
2. Confirm the page count matches the paper document.
3. Zoom in on the smallest text to make sure it is readable.
4. If the file is too large for email, compress it with the **Compress** tab; [PDF compression explained](/blog/pdf-compression-explained) covers the trade-offs.

## Wrapping up

Scanning several pages into one PDF comes down to good light, steady captures, and a careful check of order and orientation before you save. Pick a page size that suits the recipient, crop out the background, give the file a clear name, and use OCR when the words need to be searchable or reused.`,
  faq: [
    {
      q: "Can I scan multiple pages into one PDF on my phone for free?",
      a: "Yes. Snapdeft's Scan & PDF tool lets you capture or add several pages, reorder and rotate them, and save one PDF for free in the browser or the iPhone and Android apps. The pages are processed on your device.",
    },
    {
      q: "Should I use A4 or Letter for scanned documents?",
      a: "Use Letter for recipients in the US and Canada and A4 almost everywhere else. If the pages are odd sizes, such as receipts, the Fit option makes each page match the shape of the photo.",
    },
    {
      q: "How do I get the text out of a scanned PDF?",
      a: "Run OCR on it. The Read text tab extracts English and Arabic text in your browser for free, and an optional AI option, which uses AI credits, can help with difficult pages. You can copy the text or save it as a .txt file.",
    },
  ],
};
