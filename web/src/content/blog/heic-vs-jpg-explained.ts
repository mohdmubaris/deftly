import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "heic-vs-jpg-explained",
  title: "HEIC vs JPG Explained: Which Photo Format Should You Use?",
  description:
    "What HEIC is, why iPhones use it, where it breaks (Windows, uploads, older apps) and when to convert to JPG — plus how to do it privately in your browser.",
  category: "images",
  tags: ["heic", "jpg", "iphone", "image formats", "photo conversion"],
  published: "2026-10-03",
  updated: "2026-11-18",
  emoji: "camera",
  tools: ["image-converter"],
  body: `If you have ever emailed an iPhone photo to a colleague and heard back "I can't open this", you have met HEIC. It is the default photo format on iPhones, and for most of the time it quietly does its job well. The trouble starts the moment a photo leaves the Apple world. This guide explains what HEIC is, how it compares with JPG, and how to decide whether to keep it or convert.

## What HEIC actually is

HEIC is short for *High Efficiency Image Container*. Strictly speaking, it is Apple's flavor of **HEIF** (High Efficiency Image File Format), a container standard that can hold one image, several images, depth data, or even short animations. Inside the container, the picture itself is compressed with **HEVC** (also called H.265), the same family of compression used for modern video.

Apple made HEIC the default for iPhone photos with iOS 11 in 2017. The appeal was simple: phone cameras were getting better, photos were getting bigger, and storage was filling up. HEVC-based compression lets a HEIC photo look about the same as a JPG while taking noticeably less space — often described as roughly half the size, though the real saving depends heavily on the scene and settings.

HEIC also supports things JPG cannot do well:

- **16-bit color depth** (JPG is limited to 8 bits per channel), which helps with smooth gradients like skies
- **Transparency** and auxiliary data such as depth maps used for Portrait mode
- **Multiple images in one file**, which is how bursts and Live Photo stills can be packaged

JPG, by contrast, dates from the early 1990s. It is less efficient, but it is understood by practically every device, browser, printer kiosk and piece of software ever made.

## HEIC vs JPG at a glance

| | HEIC | JPG |
|---|---|---|
| Typical file size | Smaller for similar quality | Larger for similar quality |
| Compression | HEVC (H.265) | JPEG (DCT-based) |
| Color depth | Up to 16-bit | 8-bit |
| Transparency | Supported | Not supported |
| Opens on iPhone and Mac | Yes, natively | Yes |
| Opens on Windows | Often needs an extra codec or app | Yes |
| Website and form uploads | Frequently rejected | Almost always accepted |
| Best for | Storing photos on Apple devices | Sharing, uploading, printing |

## Where HEIC causes problems

HEIC is well supported inside Apple's ecosystem, and many Android phones can now read it too. Outside that, support is patchy:

- **Windows PCs.** Depending on the version and what is installed, Windows may need an extra HEIF/HEVC extension before Photos can open HEIC files. Some of those extensions have been paid add-ons, and availability has changed over time, so it is worth checking Microsoft's current guidance if you rely on it.
- **Web uploads.** Government portals, job application sites, school systems and many online shops only accept JPG or PNG. A HEIC file may be rejected outright or uploaded and then shown as a broken image.
- **Older software.** Older versions of photo editors, office suites and print-shop kiosks may not recognize the format at all.
- **Browsers.** At the time of writing, most desktop browsers do not display HEIC images directly on web pages, which is why websites rarely accept them.

The good news: iPhones often convert automatically when sharing through Mail or copying to a PC over USB with the default setting. Problems tend to appear with cloud sync folders, forwarding files from a Mac, and file-picker uploads in some browsers.

## The iPhone "Most Compatible" setting

If you constantly run into HEIC trouble, you can tell your iPhone to shoot JPG instead. Go to **Settings > Camera > Formats** and choose **Most Compatible**. New photos will be saved as JPG (and videos as H.264 instead of HEVC).

Before you flip that switch, weigh the trade-offs:

- Your photos will take up noticeably more storage on the phone and in iCloud.
- Some camera features may require High Efficiency. For example, certain high-frame-rate or high-resolution video modes and ProRAW-related options are tied to specific format settings, and these change between iPhone models and iOS versions.
- It only affects new photos. Everything already in your library stays HEIC.

There is a second, less-known setting under **Settings > Photos > Transfer to Mac or PC**. "Automatic" converts to a compatible format when copying to a computer; "Keep Originals" sends HEIC as-is. If Windows keeps showing you HEIC files, check that this is set to Automatic.

## When to keep HEIC and when to convert

A practical rule: **store in HEIC, share in JPG when in doubt.**

Keep HEIC when:

1. The photos live on your iPhone, iPad or Mac and you mostly view them there.
2. You are short on storage and want the space savings.
3. You plan to edit later and want the extra color depth.

Convert to JPG when:

1. You are uploading to a website, form or portal that lists accepted formats (JPG is almost always on the list).
2. You are sending to someone on Windows or an older device.
3. You are printing at a shop or kiosk.
4. You need a file that will still open without fuss years from now on unknown software.

If you need transparency (for a logo or a cut-out), convert to PNG instead of JPG, since JPG has no transparent background. The [HEIC to PNG converter](/convert/heic-to-png) handles that case.

> Converting HEIC to JPG is a one-way trip in quality terms: JPG is lossy and 8-bit, so keep the original HEIC if you might want to edit the photo seriously later.

## How to convert HEIC to JPG privately in your browser

Many converter websites upload your photos to a server to do the work. Personal photos can contain faces, documents and — in hidden metadata — the GPS location where they were taken, so it's worth choosing a tool that doesn't send them anywhere.

Snapdeft's [Image Converter](/tools/image-converter) does the conversion on your device, in the browser, so your photos are never stored on Snapdeft's servers. Like most Snapdeft tools it is free, with optional AI ✦ features elsewhere in the app for the jobs that genuinely need them. Here is the workflow:

1. Open the [HEIC to JPG converter](/convert/heic-to-jpg) or the full Image Converter.
2. Drop in one photo or a whole batch of HEIC files.
3. Choose **JPG** as the output. Use the quality slider: around 85 is a sensible default that keeps photos sharp while trimming size; go higher for printing.
4. If you are sharing publicly, turn on metadata removal to strip hidden details such as location.
5. Optionally resize — for example, for a social post or a form with a maximum pixel size.
6. Download the converted files.

If you have a lot of iPhone photos to move to a Windows PC, the step-by-step guide on [converting iPhone photos to JPG](/how-to/convert-iphone-photos-to-jpg) covers the bulk workflow in more detail.

## Quality and size: what to expect after converting

A converted JPG will usually be **larger** than the HEIC it came from, sometimes noticeably so. That's not a bug; it is the efficiency gap between the two compression methods. If size matters (email attachments, upload limits), lower the JPG quality slightly or reduce the pixel dimensions. Dropping a 12-megapixel photo to around 2,000 pixels on the long edge is plenty for screens and most uploads, and it shrinks the file dramatically. For more on hitting a specific size, see [how to compress images for email](/how-to/compress-images-for-email).

Visually, a high-quality JPG made from a HEIC looks the same as the original to almost everyone at normal viewing sizes.

If you are building a website rather than sharing a single photo, JPG may not be the best target at all — modern formats like WebP and AVIF are usually smaller still. Our guide to the [best image format for websites](/blog/best-image-format-for-websites) walks through that decision.

## Wrapping up

HEIC is a genuinely better format for storing photos: smaller files, richer color, more features. JPG is the better format for getting photos *into other people's hands* without friction. You don't have to pick one forever. Let your iPhone keep its efficient HEIC library, and convert to JPG on the way out whenever you're uploading, printing or sharing with someone outside the Apple ecosystem — ideally with a tool that keeps your photos on your own device.`,
  faq: [
    {
      q: "Does converting HEIC to JPG reduce quality?",
      a: "Slightly, in theory: JPG is lossy and limited to 8-bit color, so some information is discarded. At a high quality setting (around 85–95), most people can't see a difference at normal viewing sizes. Keep the original HEIC if you plan to edit heavily later.",
    },
    {
      q: "Why is my converted JPG bigger than the HEIC file?",
      a: "HEIC uses more efficient compression than JPG, so the same picture needs more bytes as a JPG. Lower the quality a little or reduce the pixel dimensions if you need a smaller file.",
    },
    {
      q: "Can I stop my iPhone from taking HEIC photos?",
      a: "Yes. Go to Settings > Camera > Formats and choose Most Compatible. New photos will be saved as JPG, but they will use more storage, and some camera modes may require the High Efficiency setting depending on your model and iOS version.",
    },
  ],
};
