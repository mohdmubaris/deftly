import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "keep-your-files-private-on-device-processing",
  title: "Keep Your Files Private: Why On-Device Processing Matters",
  description:
    "Free converter sites can keep copies of what you upload. Learn how in-browser processing works, how to verify it, and how to strip hidden photo metadata.",
  category: "privacy",
  tags: ["privacy", "on-device", "metadata", "exif", "security"],
  published: "2026-10-09",
  updated: "2026-11-20",
  emoji: "lock",
  tools: ["image-converter", "compressor", "pdf-scanner"],
  body: `Most of us have done it: you need to turn a HEIC photo into a JPG or shrink a PDF before a deadline, so you search for a free converter, drop the file in and download the result. It works. But you've just handed a copy of that file to a server you know nothing about. For a meme, that's fine. For a passport scan, a bank statement or a medical letter, it deserves a second thought.

This guide explains what actually happens when you upload a file, what "on-device" or "in-browser" processing means, how to check a site's claims yourself, and how to remove the hidden information your files carry without you noticing.

## Why uploading to random converter sites is a risk

When a website converts a file on its server, your file travels across the internet, lands on a machine you don't control, gets processed, and (hopefully) gets deleted. Each of those steps is a place where things can go wrong:

- **Retention you can't see.** A privacy policy might say files are deleted "after a few hours", or it might say nothing at all. You have no way to confirm either way.
- **Logs and backups.** Even when the main copy is deleted, files can linger in backups, caches or debug logs.
- **Breaches.** A server full of user uploads is an attractive target. If it's compromised, your documents go with it.
- **Unclear ownership.** Some terms of service grant the operator broad rights over uploaded content. Few people read that far.
- **Lookalike sites.** Ads at the top of search results sometimes point to copycat tools that exist mainly to collect data or push downloads.

None of this means every online converter is malicious. Plenty are run responsibly. The point is that with server-side processing you're relying on trust, and you usually have very little to base that trust on.

## What on-device and in-browser processing means

On-device processing flips the model: instead of sending your file to the code, the website sends the code to you. Your browser downloads the conversion logic once, then runs it locally on your own computer or phone. The file is read from your disk into the browser's memory, transformed there, and saved back to your disk. It never needs to leave your device.

Modern browsers make this practical. Technologies like **WebAssembly** let sites run fast, compiled code (the same kind of image and video libraries desktop apps use) right inside a browser tab. Built-in features such as the canvas and media APIs handle image decoding, resizing and re-encoding. The result is that tasks which once needed a server, like converting HEIC, compressing a video or building a PDF, can now happen entirely on your machine.

That's how most Snapdeft tools work. The [Image Converter](/tools/image-converter), the [Compressor](/tools/compressor) and the core [Scan & PDF](/tools/pdf-scanner) features process files in your browser or in the iPhone and Android apps, so your files are never stored on Snapdeft's servers. Because the work happens on your hardware, these tools are free and unlimited. Very large files may take a little longer on an older phone, which is the honest trade-off.

## How to check a site's claims yourself

You don't have to take anyone's word for it, including ours. Two simple tests work in any desktop browser.

### Test 1: Watch the network tab

1. Open the tool page, then open developer tools (F12 on Windows, or Cmd+Option+I on a Mac) and choose the **Network** tab.
2. Clear the list so you start fresh.
3. Add your file and run the conversion.
4. Look at the requests that appear. Sort by size if you like. If a request roughly the size of your file is sent out (usually a POST or PUT), the file was uploaded. If you only see small requests or none at all, the work happened locally.

### Test 2: Go offline after the page loads

1. Load the tool page and let it finish loading completely.
2. Turn off Wi-Fi, unplug the network cable, or use the developer tools "Offline" option.
3. Try the conversion. If it still works, the file couldn't have been sent anywhere.

> Some tools download extra components the first time you use a feature, such as language data for text recognition or a video encoder. Run the feature once while online, then try the offline test.

## Hidden metadata: what your files say about you

Even when a file stays private during conversion, the file itself may reveal more than you intend once you share it.

**Photos** usually carry EXIF data. Depending on your phone and settings, that can include the exact GPS coordinates where the photo was taken, the date and time, and the phone model. Post a photo of something you're selling, taken at home, and you may be publishing your home location. Many big social platforms strip this data on upload, but email attachments, messaging apps sending "as a file", cloud share links and marketplace sites may not. Behavior varies and changes over time, so don't rely on it.

**Documents** have their own metadata. Word files and PDFs can store the author's name, the organization, the software used, edit times and sometimes comments or tracked changes. A "final" contract that still contains a colleague's deleted comments is a classic mistake.

### How to strip it

- **Photos:** The [Image Converter](/tools/image-converter) removes location and camera information automatically when it re-saves an image. Converting an iPhone photo with [HEIC to JPG](/convert/heic-to-jpg) gives you a cleaner file to share. Re-encoding through the [Compressor](/tools/compressor) also drops EXIF, which is handy when you're [compressing images for email](/how-to/compress-images-for-email) anyway.
- **Documents:** Before exporting a PDF, check the document properties in the app you wrote it in (in Word, look for the Inspect Document option) and remove author details, comments and tracked changes. Then open the final PDF and check its properties again.
- **Prevention:** You can turn off location tagging in your phone's camera settings if you rarely need it.

## What about AI features?

Some tasks genuinely need more computing power than a phone or browser offers: reading messy handwriting, summarizing a long document, or answering questions about a PDF. On Snapdeft these are marked with the ✦ sparkle and use AI credits. You get a few free every day, and the Plus and Pro plans include more, while the everyday tools stay free.

When you use an AI feature, only the file or text you choose for that action is sent securely to an AI provider to produce the result, and Snapdeft doesn't store it afterwards. That's a different privacy model from the on-device tools, and it's worth knowing which one you're using. Before using any AI service, with Snapdeft or anywhere else, ask the basic questions:

- What exactly is sent: the whole file, or one page?
- Is it kept afterwards, and for how long?
- Is it used to train models?
- Can I use the feature without an account, or is it tied to my identity?

If a service can't answer clearly, keep sensitive documents away from it.

## A practical privacy checklist

| Before you... | Check this |
|---|---|
| Use an online converter | Does it process on-device? Try the network or offline test. |
| Share a photo publicly | Strip EXIF location, especially for photos taken at home. |
| Send a PDF | Remove author fields, comments and tracked changes. |
| Use an AI feature | Know what is sent and whether it is retained. |
| Upload ID documents | Only to the official organization asking for them. |

A few more habits that pay off:

- Bookmark the tools you trust so you don't end up on lookalike sites from search ads.
- Delete converted copies from your Downloads folder once you've sent them.
- Crop out or cover information the recipient doesn't need, like account numbers on a utility bill used only as proof of address.
- For a deeper look at reducing file sizes without uploading, see our guide to [PDF compression](/blog/pdf-compression-explained).

## Wrapping up

Privacy doesn't have to mean giving up convenience. Choose tools that process files on your own device, verify that claim with a quick network or offline check, clean the metadata out of anything you share, and be deliberate about what you send to AI services. Those few habits cover most of the risk that comes with everyday file chores.`,
  faq: [
    {
      q: "How can I tell if a website uploads my file?",
      a: "Open your browser's developer tools, go to the Network tab and run the conversion. A large outgoing request about the size of your file means it was uploaded. You can also load the page, go offline and see whether the tool still works.",
    },
    {
      q: "Does converting a photo remove its GPS location?",
      a: "It depends on the tool. Snapdeft's Image Converter removes location and camera data automatically when it re-saves an image. Other tools may copy the metadata over, so check before sharing.",
    },
    {
      q: "Are Snapdeft's AI features processed on my device?",
      a: "No. AI features marked with the ✦ sparkle send only the file or text you choose to an AI provider to produce the result, and Snapdeft doesn't store it afterwards. The everyday tools, such as converting and compressing, run on your device.",
    },
  ],
};
