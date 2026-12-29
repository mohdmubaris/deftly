import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "avif-explained",
  title: "AVIF Explained: Smaller Images, Support and Trade-offs",
  description:
    "What the AVIF image format is, how it compares with JPG and WebP on size and quality, where it is supported, and how to use it safely with fallbacks.",
  category: "images",
  tags: ["avif", "image formats", "webp", "web performance"],
  published: "2026-10-29",
  emoji: "sparkles",
  cover: "/blog/avif-explained.webp",
  tools: ["image-converter"],
  body: `AVIF is one of the newer image formats you are likely to see on the web, either because a site serves it or because a tool offers it as an export option. It promises much smaller files than JPG at similar quality, and in many cases it delivers. It also has trade-offs that are worth knowing before you convert a whole library. This guide covers what AVIF is, how it compares with the formats you already know, and when it makes sense to use it.

## What AVIF is

AVIF stands for *AV1 Image File Format*. It stores images compressed with **AV1**, a royalty-free video codec developed by the Alliance for Open Media, a group that includes major browser makers, streaming services and chip companies. Like HEIC, AVIF uses the HEIF container, but it swaps the patent-encumbered HEVC codec for AV1.

The basic idea is that modern video codecs are very good at compressing single frames, so a still image can be treated as a one-frame video. AVIF inherits several useful features from that approach:

- **Lossy and lossless compression**
- **Transparency** (an alpha channel)
- **High bit depth** and support for HDR and wide color gamuts
- **Animation**, as an alternative to GIF or animated WebP

## How AVIF compares on size and quality

Compression results depend heavily on the image and the settings, so any single percentage would be misleading. In general terms:

| | JPG | WebP | AVIF |
|---|---|---|---|
| File size at similar quality | Largest | Smaller | Often smallest |
| Transparency | No | Yes | Yes |
| HDR and high bit depth | No | No | Yes |
| Encoding speed | Fast | Fast | Slower |
| Browser support | Universal | All modern browsers | Most modern browsers |
| Desktop app support | Universal | Good and improving | Patchier |

AVIF tends to shine on photos with smooth areas such as skies, skin and gradients, where JPG shows blocky artifacts at low quality. At aggressive settings AVIF softens detail rather than producing blocks, which many people find less objectionable, though fine textures such as fabric or foliage can look smeared. For screenshots and text-heavy graphics, lossless PNG or WebP can still be the safer choice.

## Encoding speed

The main practical drawback of AVIF is that it is **slower to create**. Encoding an AVIF can take noticeably longer than saving the same image as JPG or WebP, especially at high quality or large dimensions. Decoding (displaying) is fast enough for everyday use.

For a handful of images this hardly matters. For a site that generates thousands of image variants on the fly, it can affect build times or server load, which is one reason some sites pre-generate AVIF files ahead of time instead of creating them on request.

## Where AVIF is supported

At the time of writing, current versions of Chrome, Edge, Firefox and Safari can all display AVIF, so most visitors on up-to-date browsers will see it. Support is less consistent in other places:

- **Older browsers and operating systems** may not display it at all.
- **Desktop software**, including some photo editors and office tools, may not open AVIF files.
- **Upload forms, marketplaces and print services** usually expect JPG or PNG.
- **Email clients** vary widely.

Support changes quickly, so check an up-to-date compatibility table or the documentation for the specific app or service you care about.

## When to use AVIF

AVIF is a strong choice when you control how the image is delivered and can provide a fallback:

- **Website photos and hero images**, where smaller files help pages load faster
- **Large image galleries**, where savings add up across many files
- **Images with transparency** that would otherwise be heavy PNGs

It is a weaker choice when the file needs to travel:

- **Sending photos to people** who may open them in any app
- **Uploading to forms or marketplaces** with format restrictions
- **Archiving originals**, where you want the widest possible future compatibility

For a broader comparison of formats for websites, see [the best image format for websites](/blog/best-image-format-for-websites).

## Always plan a fallback

On a website, the safest approach is to offer AVIF alongside a more widely supported format. HTML's picture element lets a browser choose the first format it understands, so you can list AVIF first, then WebP, then JPG. Many image services and frameworks can do this automatically by checking what the browser says it accepts.

> Keep your original JPG or PNG files as masters. Generate AVIF from those, rather than converting AVIF back and forth, so you always have a high-quality source.

## Converting to and from AVIF

Snapdeft's [Image Converter](/tools/image-converter) can create and read AVIF in the browser. Images are processed on your device and never stored on Snapdeft's servers. The converter is free to use, with optional AI ✦ features available elsewhere in the app for other jobs.

- To make AVIF versions of your website images, use [JPG to AVIF](/convert/jpg-to-avif) or, for graphics with transparency, [PNG to AVIF](/convert/png-to-avif). Start around the default quality and compare the result with the original at full size before lowering it further.
- If you have received an AVIF that will not open in an app or upload form, use [AVIF to JPG](/convert/avif-to-jpg). If it has transparent areas, convert to PNG instead or choose a background color for the fill.

Because AVIF encoding is slower, large batches can take a little longer than JPG or WebP conversions. Resizing images to the dimensions you actually need before converting saves both time and bytes.

## Wrapping up

AVIF offers some of the smallest image files available today, along with transparency and HDR support, at the cost of slower encoding and less consistent support outside modern browsers. Use it for images you serve on the web, with WebP or JPG as a fallback, and convert to JPG or PNG whenever a file needs to work in any app or form.`,
  faq: [
    {
      q: "Is AVIF better than WebP?",
      a: "AVIF often produces smaller files than WebP at similar quality, especially for photos with smooth gradients, but it encodes more slowly and has less consistent support outside modern browsers. Many sites serve AVIF with WebP or JPG as a fallback.",
    },
    {
      q: "Can every browser display AVIF?",
      a: "At the time of writing, current versions of Chrome, Edge, Firefox and Safari support AVIF, but older browsers and some apps do not. Check an up-to-date compatibility table and provide a fallback format on websites.",
    },
    {
      q: "How do I open an AVIF file that won't load in my app?",
      a: "Convert it to JPG, or to PNG if it has transparency. Snapdeft's Image Converter does this in your browser without storing the file on a server.",
    },
  ],
};
