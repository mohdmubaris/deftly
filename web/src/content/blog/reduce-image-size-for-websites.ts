import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "reduce-image-size-for-websites",
  title: "How to Reduce Image Size for Websites Without Losing Quality",
  description:
    "A practical guide to faster pages: resize to the right dimensions, pick WebP or AVIF, choose sensible quality settings, lazy-load and strip hidden metadata.",
  category: "images",
  tags: ["web performance", "image optimization", "core web vitals", "webp", "avif"],
  published: "2026-09-08",
  emoji: "camera",
  cover: "/blog/reduce-image-size-for-websites.webp",
  tools: ["image-converter", "compressor"],
  body: `Images are usually the heaviest part of a web page. A single unoptimized hero photo straight from a phone or camera can weigh more than all of the page's code combined, and it is often the first big thing a visitor waits for. The good news is that most of the savings come from a few simple decisions: the right dimensions, the right format and a sensible quality setting. This guide walks through each one, explains how responsive images and lazy loading fit in, and covers the hidden data you probably don't want to publish.

## Why image size matters: Core Web Vitals and LCP

Google's Core Web Vitals are a set of metrics that describe how a page feels to real visitors. The one most affected by images is **Largest Contentful Paint (LCP)**: the time it takes for the largest visible element, frequently a hero image or a product photo, to finish rendering. At the time of writing, Google describes an LCP of 2.5 seconds or less as "good", but thresholds and guidance can change, so check the current documentation on web.dev if you are working to a target.

A large image hurts LCP in two ways. It takes longer to download, especially on mobile connections, and it takes longer for the browser to decode. Shrinking the file helps both. Beyond metrics, smaller images also mean less data for visitors on metered plans and lower bandwidth costs for you.

## Dimensions first, file size second

The single biggest win is usually not compression at all. It is **resizing the image to the size it is actually displayed at**.

A modern phone photo is often around 4,000 pixels wide. If your content column is 800 pixels wide, the browser downloads all of those pixels and then throws most of them away. Even on high-density screens, which can use roughly twice the CSS width in real pixels, an 800-pixel column rarely needs an image wider than about 1,600 pixels.

A useful rule of thumb:

- **Full-width hero images:** around 1,920 to 2,560 pixels wide is plenty for most layouts
- **Content images in an article column:** about twice the column width in CSS pixels
- **Thumbnails and cards:** about twice the displayed size, often 400 to 800 pixels
- **Logos and icons:** use SVG where you can, since vectors stay sharp at any size

Only after the dimensions are right does it make sense to fine-tune compression. Compressing a 4,000-pixel image hard to make it small usually looks worse than gently compressing a correctly sized one.

## Choosing a format

Different formats suit different kinds of images. Here is a quick comparison for web use:

| Format | Best for | Transparency | Notes |
|---|---|---|---|
| AVIF | Photos and graphics where size matters most | Yes | Usually the smallest files; slower to encode; supported by current major browsers |
| WebP | Photos and graphics on almost any site | Yes | Small files with very broad browser support |
| JPG | Photos where maximum compatibility matters | No | Universal, but larger than WebP or AVIF at similar quality |
| PNG | Screenshots, flat graphics, images needing exact pixels | Yes | Lossless, so photos become very large |
| SVG | Logos, icons, simple illustrations | Yes | Vector, tiny for simple shapes, not for photos |

For most sites today, **WebP is the safe default** and **AVIF is worth testing** for large photos. Browser support for both is broad among current browsers, but if you need to support older devices, serving a JPG fallback is still common practice. For a deeper look at the trade-offs, see our guide to the [best image format for websites](/blog/best-image-format-for-websites).

If you have a folder of existing JPGs or PNGs, you can batch them through the [Image Converter](/tools/image-converter), for example [JPG to WebP](/convert/jpg-to-webp) or [PNG to AVIF](/convert/png-to-avif).

## Quality settings that work

Lossy formats (JPG, WebP, AVIF) let you choose a quality level, usually on a scale up to 100. Higher is not always better: above a certain point the file grows much faster than the visible improvement. Exact numbers differ between encoders, so treat these as starting points, not rules:

- **JPG:** around 75 to 85 is a common range for web photos
- **WebP:** around 70 to 85 often looks similar to a higher-quality JPG
- **AVIF:** can often go lower, around 50 to 70, before artifacts become visible

The honest way to choose is to look. Export at two or three quality levels, view them at the size they will actually appear on the page, and pick the smallest one you can't tell apart from the original. Pay attention to areas that show compression first: skies, skin tones, smooth gradients and fine text.

> If you have a hard size limit, such as a CMS that rejects uploads over a certain size, the [Compressor](/tools/compressor) can aim for a target size per file and cap the longest edge, so you don't have to guess at quality numbers.

## Responsive images and lazy loading, explained

Even a well-sized image is the wrong size for someone. A visitor on a phone doesn't need the 2,000-pixel version meant for a large monitor. **Responsive images** solve this by letting you offer the browser several versions of the same picture at different widths, along with a hint about how wide the image will be displayed in your layout. The browser then picks the smallest version that will still look sharp on that particular screen. In HTML this is done with the srcset and sizes attributes, and many frameworks and content management systems generate them for you if you upload a large enough original.

In practice, that means exporting the same image at a few widths, for example 640, 1,280 and 1,920 pixels, and letting the page offer all of them.

**Lazy loading** is about timing rather than size. It tells the browser not to download images that are far down the page until the visitor scrolls near them. Modern browsers support this natively with a single loading attribute set to "lazy". It saves data for visitors who never scroll that far and lets the browser spend its early bandwidth on what is visible.

There is one important exception: **don't lazy-load the image that is likely to be your LCP element**, usually the hero image at the top of the page. Delaying it makes LCP worse, not better. Load it normally, and consider marking it as high priority if your framework supports that.

Two more small habits help the page feel stable:

- Always give images a width and height (or an aspect ratio in CSS) so the layout doesn't jump when they load
- Avoid using huge background images in CSS for content that could be a regular image, since they are harder for the browser to prioritize

## Strip metadata before you publish

Photos from phones and cameras carry hidden information called EXIF metadata: the camera model, the date and time, editing software and, often, **the GPS coordinates where the photo was taken**. On a website, that data adds a little weight and, more importantly, can reveal where you live or work.

Many image pipelines remove it automatically, but not all do, and you can't always tell from the file. The Image Converter has a "Remove hidden info" option that strips location, camera details and dates as it converts. Re-encoding through the Compressor also drops EXIF data. If privacy is the main concern, our guide on how to [remove location from photos](/how-to/remove-location-from-photos) goes into more detail.

## A simple workflow

Putting it together, a routine for each new image might look like this:

1. Start from the highest-quality original you have
2. Crop to the composition you want on the page
3. Resize to the largest width the layout needs (and export smaller widths if you use responsive images)
4. Convert to WebP or AVIF, keeping a JPG fallback if you need one
5. Pick the lowest quality setting that still looks right at display size
6. Strip metadata
7. Add width, height and alt text when you place it on the page, and lazy-load it unless it is above the fold

Snapdeft's image tools are free and unlimited because they run in your browser or on your device, and your files are never stored on Snapdeft's servers. Some other tools on the site offer optional AI features marked with ✦, but resizing, converting and compressing images doesn't use them. The same tools are available in the iPhone and Android apps if you prepare images on your phone.

## Wrapping up

Faster images come down to a short list: right dimensions, a modern format, a quality level you have actually looked at, smart loading and no hidden metadata. None of it requires special software or a large budget. Spend a few minutes on your heaviest pages first, measure LCP before and after, and make the routine a habit for every new image you publish.`,
  faq: [
    {
      q: "What is a good file size for a website image?",
      a: "There is no single number, because it depends on the image's dimensions and content. As a rough guide, many content photos can be well under a few hundred kilobytes once they are resized to their display size and saved as WebP or AVIF. Large hero images may be bigger. Judge by how it looks at display size and by your page's LCP.",
    },
    {
      q: "Should I use WebP or AVIF?",
      a: "WebP is a safe default with very broad browser support. AVIF often produces smaller files for photos but takes longer to encode. Many sites test both on their largest images and keep whichever looks right at the smaller size, with a JPG fallback if older browsers matter.",
    },
    {
      q: "Does compressing an image remove its EXIF data?",
      a: "It depends on the tool. Re-encoding an image in the browser typically drops EXIF data, and Snapdeft's Image Converter has an explicit option to remove location, camera details and dates. Always check if privacy matters, because some tools copy metadata across.",
    },
  ],
};
