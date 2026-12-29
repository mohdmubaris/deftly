import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "open-heic-files-on-windows",
  title: "How to Open HEIC Files on Windows (and When to Convert)",
  description:
    "Why Windows struggles with iPhone HEIC photos, what the codec extensions do, and how to convert HEIC to JPG in your browser or avoid the problem at transfer.",
  category: "images",
  tags: ["heic", "windows", "iphone", "jpg", "photo conversion"],
  published: "2026-09-22",
  emoji: "laptop",
  cover: "/blog/open-heic-files-on-windows.webp",
  tools: ["image-converter"],
  body: `You copy photos from an iPhone to a Windows PC, double-click one, and get an error, a blank thumbnail, or a prompt to install something. The files end in .heic, and Windows does not always know what to do with them. The photos are fine; the PC just lacks the right decoder. This guide explains why that happens and gives you three ways around it, from installing support to converting the files to JPG.

## Why Windows can't open HEIC by default

HEIC is the format iPhones use for photos by default. It is a container (HEIF) holding an image compressed with **HEVC**, also known as H.265, the same compression family used for modern video. HEVC is covered by patents and licensing fees, which is a big part of why support is not simply built into every operating system and app.

On Windows, HEIC support has historically been split into two pieces:

- A **HEIF image extension**, which teaches Windows how to read the container
- An **HEVC video extension**, which provides the decoder for the compressed image inside

Without both, you might see thumbnails but not full images, or nothing at all. Some apps, such as certain photo editors, bring their own decoder, so a file may open in one program and fail in another. Our explainer on [HEIC vs JPG](/blog/heic-vs-jpg-explained) covers the format itself in more depth.

## Option 1: Install the codec extensions

Microsoft has offered the HEIF and HEVC extensions through the Microsoft Store. Some PCs come with them preinstalled by the manufacturer. At various times the HEVC extension has been a small paid download, and the details of what is included with which version of Windows have changed over time. Check Microsoft's current guidance and the Store listing before you buy anything, and only install extensions from the official Store.

Once both are installed, the Photos app and File Explorer thumbnails should handle HEIC files. This is a good option if you regularly receive iPhone photos and just want to view them.

It is less helpful if you need to **share** the photos. Installing a codec on your PC does nothing for the colleague, website, or print shop you send the files to next. For that, you need a JPG.

## Option 2: Convert HEIC to JPG in your browser

Converting gives you files that open everywhere: every version of Windows, every browser, office software, and upload forms that only accept JPG or PNG. Snapdeft's [Image Converter](/tools/image-converter) runs in the browser, so you do not need to install anything on the PC, and the photos are processed on your device rather than uploaded and stored on a server.

1. Open the [HEIC to JPG converter](/convert/heic-to-jpg) in any modern browser.
2. Drop in one photo or a whole folder's worth.
3. Choose **JPG** as the output and set the quality. Around 85 is a good balance of sharpness and size.
4. Leave metadata removal on if you are sharing the photos, since it strips details such as GPS location.
5. Optionally resize, for example to a maximum of 1,920 pixels for screens.
6. Download the converted files.

If a photo has a transparent area or you want lossless output for editing, the [HEIC to PNG converter](/convert/heic-to-png) is the alternative, at the cost of much larger files. The converter is free, as are most Snapdeft tools; the optional AI ✦ features elsewhere in the app are not needed here.

> Converted JPGs are usually larger than the HEIC originals. That is expected, because JPG compression is less efficient. Lower the quality slightly or resize if file size matters.

## Option 3: Fix it at the source on the iPhone

If you move photos to Windows often, you can reduce the problem before the files ever reach the PC.

### Transfer setting for USB

On the iPhone, go to **Settings > Photos** and look for the section about transferring to Mac or PC. With **Automatic** selected, the iPhone converts photos to a compatible format when you copy them over a cable. **Keep Originals** sends the HEIC files as they are. Automatic is the better choice for Windows users who just want photos that open. Menu names can vary between iOS versions.

### Camera capture format

Under **Settings > Camera > Formats**, choosing **Most Compatible** makes the camera save new photos as JPG. This avoids HEIC entirely, but photos use noticeably more storage on the phone and in iCloud, and some camera features may require the High Efficiency setting depending on your model. Existing photos stay as HEIC.

### Sharing apps

Many sharing routes, such as attaching a photo to an email from the Photos app, convert to JPG on the way out. Cloud sync folders and AirDrop to a Mac followed by a copy to Windows are more likely to keep the HEIC original.

## Which option should you choose?

| Situation | Best approach |
|---|---|
| You only view iPhone photos on your own PC | Install the official extensions |
| You need to upload or share the photos | Convert to JPG |
| You copy photos over USB regularly | Set the iPhone transfer option to Automatic |
| You never want HEIC files again | Switch the camera to Most Compatible |
| You are on a shared or work PC where you cannot install apps | Convert in the browser |

Many people combine two: keep HEIC on the phone for its smaller files and convert in batches when photos need to leave. The guide on [converting iPhone photos to JPG](/how-to/convert-iphone-photos-to-jpg) covers bulk conversion in more detail.

## A note on privacy

Photos often contain more than the picture. HEIC and JPG files can both carry metadata such as the date, camera model, and the GPS location where the photo was taken. Before posting photos publicly or sending them to people you do not know well, it is worth stripping that information. See [how to remove location from photos](/how-to/remove-location-from-photos) for the details.

## Wrapping up

Windows cannot always open HEIC files because the underlying HEVC compression needs a separate, licensed decoder. If you just want to view the photos, the official extensions may be enough. If the photos need to go anywhere else, converting to JPG is the reliable fix, and adjusting your iPhone's transfer setting can stop the problem from recurring.`,
  faq: [
    {
      q: "Why do HEIC files show a thumbnail but won't open on Windows?",
      a: "Windows may have the HEIF image extension but not the HEVC decoder, or an app may lack its own decoder. Installing both official extensions or converting the file to JPG usually solves it.",
    },
    {
      q: "Is the HEVC extension free on Windows?",
      a: "It has varied. At times it has been a small paid download from the Microsoft Store, and some PCs include it preinstalled. Check the current Store listing and Microsoft's guidance before installing.",
    },
    {
      q: "Can I convert HEIC to JPG on Windows without installing software?",
      a: "Yes. A browser-based converter such as Snapdeft's Image Converter works in any modern browser, processes the photos on your device, and lets you download JPGs that open everywhere.",
    },
  ],
};
