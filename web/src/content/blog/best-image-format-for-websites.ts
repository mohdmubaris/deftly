import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "best-image-format-for-websites",
  title: "Best Image Format for Websites in 2026: AVIF, WebP, JPG or PNG?",
  description:
    "A practical 2026 guide to choosing AVIF, WebP, JPG, PNG or SVG for your website, with quality settings, responsive sizing tips and fallbacks that work.",
  category: "images",
  tags: ["avif", "webp", "web performance", "image formats", "core web vitals"],
  published: "2026-11-05",
  emoji: "laptop",
  tools: ["image-converter", "compressor"],
  body: `Images are usually the heaviest thing on a web page, and they are often the element that decides how fast a page *feels*. Picking the right format is one of the cheapest performance wins available: the same photo can be several times smaller in one format than another with no visible difference. Here is how the main options compare in 2026 and how to choose between them without overthinking it.

## The five formats you actually need to know

**AVIF** is based on the AV1 video codec. It generally produces the smallest files for photos at a given visual quality, supports transparency and wide color, and handles smooth gradients well. Its main downsides are slower encoding (fine for build pipelines, noticeable for huge batches) and occasional softening of very fine detail at low quality settings.

**WebP** came from Google and has been around much longer. It is typically smaller than JPG for photos and smaller than PNG for graphics, supports transparency, and encodes quickly. It is the safe "modern" choice.

**JPG** (JPEG) is the universal photo format. It is less efficient than AVIF or WebP, has no transparency, but opens everywhere — which makes it the standard fallback.

**PNG** is lossless. It is ideal for screenshots, UI images, and graphics with sharp edges or text, and it supports transparency. For photos it is usually far too large.

**SVG** is not a bitmap at all but a vector format written in XML. Logos, icons and simple illustrations stay razor-sharp at any size and are often just a few kilobytes. It is the wrong choice for photos.

## Browser support in 2026

At the time of writing, both **WebP and AVIF are supported by all current major browsers**: Chrome, Edge, Firefox and Safari on desktop and mobile. WebP has had broad support for years; AVIF support arrived later, particularly in Safari, so very old devices and outdated browsers may still lack it.

That means most visitors can see AVIF today, but not literally all of them. If your audience includes people on older iPhones that can't update, older corporate machines, or embedded browsers in apps, a fallback is still sensible. Tools like caniuse.com give current support figures if you need to check for your audience.

## Which format for which image

| Image type | First choice | Fallback | Avoid |
|---|---|---|---|
| Photos, hero banners | AVIF | WebP or JPG | PNG (too heavy) |
| Product photos on white | AVIF or WebP | JPG | Uncompressed PNG |
| Cut-outs with transparency | WebP or AVIF | PNG | JPG (no transparency) |
| Screenshots with text | PNG or lossless WebP | PNG | Low-quality JPG (blurry text) |
| Logos and icons | SVG | PNG | JPG |
| Favicons | SVG or ICO | PNG | Large photos |
| Simple animations | Video (MP4/WebM) or animated WebP | GIF | Huge GIFs |

A good default for most sites: **AVIF for photos with a WebP or JPG fallback, SVG for logos and icons, PNG only where you genuinely need lossless pixels.**

## How fallbacks work with the picture element

You don't have to choose a single format for everyone. HTML's \`<picture>\` element lets you list several versions and the browser picks the first one it understands.

Inside \`<picture>\`, you add one \`<source>\` per modern format — for example, a source with \`type="image/avif"\` pointing to the AVIF file, then a source with \`type="image/webp"\` for the WebP version — and finish with a normal \`<img>\` tag pointing to the JPG. A browser that supports AVIF downloads only the AVIF; one that supports WebP but not AVIF takes the WebP; anything older falls through to the JPG. Crucially, the browser only downloads one file, so there is no performance penalty for offering choices.

Keep the \`alt\` text, \`width\` and \`height\` attributes on the \`<img>\` tag; they apply whichever source is chosen. Many frameworks and image CDNs do this negotiation automatically, so check whether your platform already handles it before writing markup by hand.

## Size matters as much as format

The best format can't save an image that is four times bigger than it needs to be. A 4,000-pixel-wide photo displayed in an 800-pixel column wastes most of its bytes, whatever the format.

- **Resize to the display size**, then add a 2x version for high-density screens. For a full-width hero, widths around 1,600–2,400 px usually cover large displays; for content images in a typical column, 800–1,200 px is often enough.
- **Use \`srcset\` and \`sizes\`** on \`<img>\` (or on each \`<source>\`) to offer several widths, so phones download small files and large monitors get sharper ones.
- **Always set \`width\` and \`height\`** so the browser reserves space and the layout doesn't jump as images load.
- **Lazy-load below-the-fold images** with \`loading="lazy"\`, but don't lazy-load the main hero image.

## Quality settings that work

Quality numbers aren't directly comparable between formats, so think in ranges and check the result by eye:

- **JPG:** about 70–85 is the usual sweet spot for web photos. Above about 90, files grow quickly for little visible gain.
- **WebP:** about 70–85 gives results similar to a slightly higher JPG setting at a smaller size.
- **AVIF:** lower numbers go further. Around 50–65 on many encoders looks comparable to a WebP or JPG in the 75–85 range, but encoders differ, so compare visually.
- **PNG:** lossless, so there's no quality slider — reduce dimensions or the color count instead, or switch to lossless WebP.

> Always compare at 100% zoom on a real page. Faces, text and smooth gradients show artifacts first; busy textures hide them.

## Why this matters for Core Web Vitals

Google's Core Web Vitals include **Largest Contentful Paint (LCP)**, which measures how long the biggest visible element takes to render. On many pages that element is an image — usually the hero photo. A smaller, correctly sized hero in a modern format reaches the screen sooner, which directly helps LCP.

A few practical points for the LCP image specifically:

1. Don't lazy-load it; consider \`fetchpriority="high"\` so the browser fetches it early.
2. Serve it in AVIF or WebP at the size it's actually displayed.
3. Reserve its space with \`width\` and \`height\` to avoid layout shift (another Core Web Vital, CLS).

Format choice is only part of the picture — server response time, render-blocking CSS and fonts matter too — but image weight is often the easiest thing to fix.

## Converting and compressing your images

If you aren't using an automated image pipeline, you can prepare files by hand. Snapdeft's [Image Converter](/tools/image-converter) turns JPG, PNG, HEIC and other formats into AVIF, WebP, JPG or PNG with a quality slider and resizing, and can strip hidden metadata such as camera location before you publish. The [Compressor](/tools/compressor) can shrink a whole batch to a target size. Both run in your browser, so your images are never stored on Snapdeft's servers, and both are free — Snapdeft's optional AI ✦ features are reserved for other jobs.

Handy shortcuts for common conversions: [JPG to AVIF](/convert/jpg-to-avif), [PNG to AVIF](/convert/png-to-avif), [JPG to WebP](/convert/jpg-to-webp), and [PNG to SVG](/convert/png-to-svg) for simple logos (complex artwork is better redrawn as a proper vector). If you sell products online, our [product photo background removal tips](/blog/product-photo-background-removal-tips) pair well with this guide.

## Wrapping up

There is no single best format, but there is a reliable default for 2026: AVIF for photos with a WebP or JPG fallback via \`<picture>\`, SVG for logos and icons, and PNG only for lossless needs like screenshots. Resize images to their display size, pick a sensible quality, set dimensions, and give your hero image priority. Do those few things and your pages will load noticeably lighter without anyone seeing a drop in quality.`,
  faq: [
    {
      q: "Is AVIF better than WebP for websites?",
      a: "For photos, AVIF usually produces smaller files at similar visual quality, while WebP encodes faster and has been supported for longer. Many sites serve AVIF first with a WebP or JPG fallback using the picture element.",
    },
    {
      q: "Should I still use JPG on my website?",
      a: "Yes, as a fallback. JPG works in every browser, so it's the safe last option inside a picture element. As the only format, it usually means larger files than necessary.",
    },
    {
      q: "What image format is best for logos?",
      a: "SVG, where possible. It stays sharp at any size and is usually tiny. If you need a bitmap, use PNG or lossless WebP so edges and text stay crisp.",
    },
  ],
};
