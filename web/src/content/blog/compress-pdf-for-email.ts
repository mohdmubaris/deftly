import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "compress-pdf-for-email",
  title: "How to Compress a PDF for Email Without Losing Readability",
  description:
    "Why PDFs bounce off email size limits, how to shrink them under 25 MB while keeping text readable, and when a share link is the better option.",
  category: "pdf",
  tags: ["pdf", "compression", "email", "attachments", "file size"],
  published: "2026-09-08",
  emoji: "page",
  cover: "/blog/compress-pdf-for-email.webp",
  tools: ["compressor", "pdf-scanner"],
  body: `You finish a report, attach it to an email, press send, and the message bounces back with a note about the attachment being too large. PDFs are usually compact, but a few scanned pages or high-resolution photos can push one well past what a mail server will accept. This guide covers the limits you are likely to hit, how to get a PDF under them without making it unreadable, and when it is smarter not to attach the file at all.

## Email attachment limits you will run into

Every email provider sets a maximum message size, and the attachment counts toward it. At the time of writing, Gmail allows up to **25 MB** of attachments per message, and many other services land somewhere in the 10 to 25 MB range. Corporate mail servers are often stricter, and the limit that matters is the *lower* of the sender's and the recipient's. Limits change, so check your provider's help pages if you are close to the line.

There is also a less obvious catch: attachments are encoded for transport, which makes them roughly a third larger on the wire than on your disk. A 20 MB PDF can behave like a 27 MB message. If you are near a limit, aim comfortably below it rather than exactly at it.

## Why some PDFs are so large

A PDF that contains only typed text and vector graphics is tiny, often under a megabyte for dozens of pages. The size almost always comes from images:

- **Scanned pages**, where every page is a full photograph of paper
- **Embedded photos** placed at camera resolution even though they print at a few inches wide
- **Exported slides** with large background images on every page
- **Embedded fonts** and duplicate resources, which add up in long documents

Knowing which case you have helps you pick the right fix. A scanned contract and a text-heavy report with one photo need different treatment. For a deeper look at what happens inside the file, see [PDF compression explained](/blog/pdf-compression-explained).

## Getting under the limit

The quickest route is a tool that lets you name the target size. Snapdeft's [Compressor](/tools/compressor) has an **Email (25 MB)** preset: drop in the PDF, pick the preset, and it works toward a file that fits. If your recipient's server is stricter, choose **Custom size** and enter a smaller number in MB, such as 10. If it cannot reach the target without wrecking the pages, it tells you the smallest size it managed so you can decide what to do next.

If you prefer more control, the [Scan & PDF tool](/tools/pdf-scanner) has a **Compress** tab with three levels:

| Level | Best for | Trade-off |
|---|---|---|
| Smallest | Chat apps, quick previews | Fine print may soften |
| Balanced | Email and most documents | Small loss of detail on close inspection |
| Best quality | Contracts, forms, anything printed | Smaller savings |

You can also nudge the image quality slider within each level. Start with Balanced, open the result, and zoom in on the smallest text before sending. Both tools run in your browser, so the PDF is processed on your device and never stored on Snapdeft's servers. They are free to use, and the optional AI ✦ features elsewhere in the app are not involved in compression.

The step-by-step guide on [how to reduce PDF size](/how-to/reduce-pdf-size) walks through the same process one step at a time.

## The rasterizing trade-off

Strong PDF compression usually works by **rasterizing** pages: each page is redrawn as an image at a chosen resolution, then saved with lossy compression. That is very effective for scanned documents, because they were images to begin with. It has side effects on PDFs that started life as text:

- **Text stops being selectable and searchable**, because it is now part of a picture
- **Links and form fields may stop working**
- **Small text can blur** at low resolutions, especially fine print and footnotes
- **Vector charts lose their crispness** when zoomed in

For a scanned document none of this matters much. For a text report it might. If the recipient needs to copy text, fill in fields, or click links, use a gentler level, or compress only the images before you export the PDF in the first place. If you need the text back after compressing a scan, the **Read text** tab in the Scan & PDF tool can pull it out of the page images.

> Keep the original file. Compression is one-way, so save the full-quality PDF and send the compressed copy.

## Practical tips before you compress

A few habits make compression gentler and more predictable:

1. **Split if it makes sense.** A 60-page document with two important pages might be better sent as just those pages.
2. **Resize photos before building the PDF.** A product photo at 1,600 pixels wide looks the same in a report as one at 6,000 pixels, at a fraction of the size. The guide on [compressing images for email](/how-to/compress-images-for-email) covers this.
3. **Scan at a sensible resolution.** For text documents, very high scan settings mostly add bytes, not readability.
4. **Check page count after merging.** If you combined files, make sure you did not include a page twice.

## When a share link is the better option

Sometimes the right answer is not to attach the file. If a PDF is still too large after reasonable compression, or if it needs to stay at full quality for printing, upload it to a cloud storage service you already use and send a link instead. This has a few advantages:

- No size limit in practice for the recipient's inbox
- You can update the file without sending a new email
- You can often revoke access later

The downside is that the recipient needs to be able to reach that service, and some workplaces block personal file-sharing links. For sensitive documents, check who the link is shared with and whether it expires. If you only need to send a signed form or a short contract, a compressed attachment is usually simpler and avoids those questions.

## Wrapping up

Most oversized PDFs are oversized because of images, so the fix is to reduce those images to what the reader actually needs. Pick a target, start with a balanced setting, and zoom in on the smallest text before you send. If the document must stay sharp or editable, go lighter on compression or share a link instead.`,
  faq: [
    {
      q: "What is the maximum PDF size I can email?",
      a: "It depends on the provider. At the time of writing Gmail allows 25 MB of attachments per message, and many other services allow between 10 and 25 MB. The recipient's server may be stricter, so aim comfortably below the limit.",
    },
    {
      q: "Will compressing a PDF make the text blurry?",
      a: "Strong settings can soften small text, because pages are redrawn as images at a lower resolution. Use a balanced or best-quality level for documents with fine print, and zoom in to check before sending.",
    },
    {
      q: "Is my PDF uploaded when I compress it with Snapdeft?",
      a: "No. PDF compression runs in your browser or the Snapdeft app, so the file is processed on your device and never stored on Snapdeft's servers.",
    },
  ],
};
