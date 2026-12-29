import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "pdf-compression-explained",
  title: "PDF Compression Explained: Why Files Get Big and How to Shrink Them",
  description:
    "Learn what makes PDFs large, how compression actually works, which DPI to choose for screen or print, and when you should leave a PDF exactly as it is.",
  category: "pdf",
  tags: ["pdf", "compression", "file size", "email", "scanning"],
  published: "2026-10-22",
  emoji: "page",
  tools: ["compressor", "pdf-scanner"],
  body: `A ten-page report can be 300 KB or 60 MB, and from the outside the two files look identical. The difference is almost always hidden inside: what kind of content the PDF holds, and how it was made. Once you understand that, it becomes much easier to shrink a file without wrecking it, and to know when shrinking it is a bad idea.

## What makes a PDF big

A PDF is a container. It can hold text, fonts, vector drawings, images, form fields, links and more. Size comes mostly from a handful of things.

- **Embedded images at high resolution.** A photo straight from a modern phone camera can be several megabytes on its own. Drop ten of them into a document and the PDF inherits all of that weight, even if each image is shown at thumbnail size on the page.
- **Scanned pages.** A scanned document is really a stack of photos, one per page. Scanning at high DPI in full color, even for black-and-white text, produces large files quickly.
- **Embedded fonts.** Most PDFs carry the fonts they use so the document looks the same everywhere. Full font files, especially for languages with large character sets, add up.
- **Duplicated resources.** Some apps embed the same logo or image again on every page instead of reusing one copy. Merging PDFs made by different tools can also duplicate fonts.
- **Leftovers.** Editing history, unused objects, thumbnails and metadata sometimes stay in the file after you no longer need them.

Text itself is tiny. A purely digital document, exported from a word processor with a few small graphics, is usually small already and has little to gain from compression.

## How PDF compression works

Most compression tools use a mix of these techniques:

1. **Image downsampling.** Reducing the resolution of images to what is actually needed. A picture shown 3 inches wide on screen doesn't need the pixel count of a poster.
2. **JPEG recompression.** Re-saving images at a lower JPEG quality. Moderate settings remove detail most people never notice; aggressive settings cause blur and blocky artifacts.
3. **Removing unused objects** and cleaning up duplicated resources.
4. **Font subsetting.** Keeping only the characters actually used rather than the whole font.

Because images are usually the heaviest part, downsampling and recompression produce most of the savings.

### How Snapdeft compresses PDFs

It's worth being clear about Snapdeft's approach, because it affects what you get back. Snapdeft rebuilds each page as a compressed image at the resolution you choose, right on your device. That works very well for scans and photo-heavy documents, and it reliably hits a size target. The trade-off: text in the result is no longer selectable or searchable, and interactive features such as links and fillable form fields don't survive. For a text-based contract you still need to edit or search, keep the original.

You can do this in two places, both free and unlimited:

- The [Compressor](/tools/compressor) lets you pick a target such as "Fit under 16 MB" for WhatsApp or "Email (25 MB)", and works out the settings for you. You can drop in PDFs alongside videos and photos as a batch.
- The compress option in [Scan & PDF](/tools/pdf-scanner) gives you three levels (Smallest, Balanced and Best quality) plus an image-quality slider, so you can control the result more directly.

Scan & PDF also has optional AI ✦ features such as text recognition and chat with PDF; compression itself doesn't use AI.

## Text-based vs scanned PDFs

Knowing which type you have tells you what to expect.

| | Text-based (digital) PDF | Scanned PDF |
|---|---|---|
| How it's made | Exported from an app | Photos or scans of paper |
| Can you select text? | Usually yes | Usually no, unless OCR was added |
| Typical size | Small, unless image-heavy | Often large |
| Expected savings | Small to moderate | Often large |
| Good fit for image-based compression? | Only if images dominate and you don't need selectable text | Yes |

A quick test: open the PDF and try to highlight a sentence. If you can, it's text-based. If the whole page selects like a picture, it's a scan.

## How much reduction to expect

There is no honest single number, because results depend entirely on what's inside. In general:

- **Scans and photo-heavy PDFs** often shrink dramatically, especially if they were scanned at high resolution or in color.
- **Mixed documents** with some images see moderate savings.
- **Text-only documents** may barely change, and image-based compression can even make them bigger, since a page image is heavier than a few lines of text.

If a file doesn't get smaller, that's a sign it was already efficient. Leave it alone.

## Choosing the right DPI

DPI (dots per inch) describes how much detail is kept for each inch of the page. Higher DPI means sharper pages and bigger files.

| Use | Reasonable range | Notes |
|---|---|---|
| Reading on a phone or laptop | 100–150 DPI | Fine for most documents and chat apps |
| Email and general office use | About 150 DPI | A good balance; small print stays legible |
| Small print, detailed diagrams | 200 DPI | Sharper, smaller savings |
| Professional printing | 300 DPI or as your printer specifies | Don't compress; send the original |

These are common rules of thumb rather than standards. In Scan & PDF, Smallest uses around 110 DPI, Balanced around 150 DPI and Best quality around 200 DPI. Start with Balanced and only go lower if you need to.

## Email attachment limits

The most common reason to compress a PDF is that an email bounces. Gmail's well-known limit is 25 MB per message, and that total includes every attachment plus the encoding overhead email adds, so a file just under 25 MB can still fail. Other providers and company mail servers often set limits of their own, sometimes lower, and they change over time. Check your provider's current help pages, or the recipient's if you know they are on a strict corporate system.

The Compressor's email preset aims a little below the limit to leave headroom. If you're sending several files, compress each one so the total fits. Our step-by-step guide on [how to reduce PDF size](/how-to/reduce-pdf-size) covers the process in detail.

## When not to compress

Compression is lossy. Once detail is gone, it's gone. Skip it, or keep the untouched original alongside, in these cases:

- **Files going to print.** Printers want full resolution; send the original or ask what they need.
- **Legal originals and signed documents.** If authenticity matters, keep the version you were sent or signed. Image-based compression also removes any embedded digital signature data. See [how to e-sign a PDF safely](/blog/how-to-e-sign-a-pdf-safely) for more.
- **Documents someone needs to edit, search or fill in**, since text and form fields become part of a flat image.
- **Archives you'll need years from now.** Storage is cheap; lost detail isn't recoverable.

## Check readability after compressing

Always open the compressed file before you send it. A quick checklist:

1. Zoom to 100% and read the smallest text on the page, including footnotes and fine print.
2. Check numbers carefully. A blurred 3 can look like an 8.
3. Look at signatures, stamps and handwriting.
4. Check any charts, diagrams or photos for blocky artifacts.
5. Confirm the page count and order are unchanged.

If anything is hard to read, step up a level and try again. When you're scanning new documents, starting with a clean, well-lit capture helps more than any compression setting; our guide to [scanning receipts](/blog/how-to-scan-receipts) has tips that apply to any paperwork.

## Wrapping up

Big PDFs are almost always big because of images, either embedded photos or scanned pages. Compression mostly works by reducing those images, so scans shrink a lot and text-only files barely change. Choose a DPI that matches where the file is going, aim a little under any email limit, keep originals of anything legal or print-bound, and always read the result before you hit send.`,
  faq: [
    {
      q: "Why did my PDF get bigger after compressing it?",
      a: "Text-only PDFs are already very efficient. Turning their pages into compressed images can add weight instead of removing it. If a file grows or barely changes, keep the original.",
    },
    {
      q: "Will compressing a PDF make the text unselectable?",
      a: "With Snapdeft, yes: each page is rebuilt as a compressed image, so text, links and form fields become part of the picture. Keep the original if you need to search, copy or edit the text.",
    },
    {
      q: "What DPI should I use for a PDF I'm emailing?",
      a: "Around 150 DPI is a sensible default for email and on-screen reading. Go higher if the document has very small print or detailed diagrams, and don't compress files meant for professional printing.",
    },
  ],
};
