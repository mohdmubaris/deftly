import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "send-large-videos-on-whatsapp",
  title: "How to Send Large Videos on WhatsApp Without Losing Quality",
  description:
    "Why WhatsApp shrinks your videos, how the media and document limits differ, and practical ways to compress, trim or share big clips so they still look good.",
  category: "video",
  tags: ["whatsapp", "video compression", "file size", "sharing"],
  published: "2026-10-14",
  emoji: "clamp",
  tools: ["compressor"],
  body: `You record a lovely two-minute clip at a birthday party, hit share in WhatsApp, and either get a "file too large" message or watch it arrive on the other phone looking blurry and blocky. Both problems have the same root cause: WhatsApp is built for fast, cheap messaging, not for shipping full-quality video. Once you understand the rules it plays by, you can work around them and still send something that looks good.

## Why WhatsApp compresses your videos

Modern phones record video at very high bitrates. A minute of 4K footage can easily run to several hundred megabytes, and even 1080p at 60 frames per second is large. If WhatsApp sent those files untouched, messages would take ages on mobile data, eat into everyone's data plans and fill up phones in group chats quickly.

So when you send a video as regular media (from the gallery or camera button), WhatsApp re-encodes it: it lowers the resolution, reduces the bitrate and sometimes the frame rate. That is why a crisp clip on your phone can look soft on the recipient's. The app's compression is designed for speed, not for preserving detail, and you have little control over how it does it.

## The limits: media vs document

WhatsApp effectively has two routes for sending a video, and they behave very differently. Exact numbers have changed over the years and can vary by platform and app version, so treat the figures below as a guide and check WhatsApp's own help center for the current limits.

| | Sent as media (gallery/camera) | Sent as a document |
|---|---|---|
| Long-standing size cap | Around 16 MB for videos | Much larger (WhatsApp has advertised up to 2 GB at the time of writing) |
| Compression | Re-encoded by WhatsApp | Sent as the original file |
| Plays inline in chat | Yes | Recipient taps to open or download |
| Best for | Quick clips, casual sharing | Full-quality footage, long videos |

The roughly **16 MB** media limit has been around for a long time and is the one people hit most often. In practice, WhatsApp may let you pick a longer video and then trim or compress it for you, but the result is still squeezed to fit its own targets.

## Option 1: Use the HD setting

Newer versions of WhatsApp show an **HD** toggle when you attach a photo or video. Choosing HD tells the app to use a higher-quality version than the standard one. It's the easiest fix when a clip is only slightly too soft, but keep in mind:

- It still isn't your original file; WhatsApp compresses HD media too, just less.
- HD files are larger, so they take longer to send and use more data for both of you.
- The option, its exact behavior and where it appears can change between updates.

## Option 2: Send it as a document

If you want the recipient to get the exact file you recorded, attach it as a **document** instead of as media. In the attach menu, choose Document, then browse to the video file. On iPhone you may need to save the video to the Files app first so it appears in the document picker.

This preserves full quality, but the trade-offs are real: the recipient sees a file icon rather than an inline player, the transfer can be very large on mobile data, and big files fill up their storage. For a 300 MB 4K clip sent to a family group of 15, that adds up quickly.

## Option 3: Compress it yourself to fit under 16 MB

The sweet spot for most people is to compress the video *before* WhatsApp sees it. When you control the compression, you choose what to keep, and a well-encoded 16 MB file usually looks much better than WhatsApp's quick re-encode of a huge original.

Three levers decide the final size:

1. **Duration.** File size grows with length. Trimming dead time at the start and end is the single most effective step — a 90-second clip cut to 45 seconds needs half the space at the same quality.
2. **Resolution.** For viewing on a phone screen, 1080p is plenty and 720p is often fine. Dropping from 4K to 1080p cuts the pixel count by three-quarters.
3. **Bitrate.** This is how many bits per second the encoder spends. To fit a target size, the bitrate has to come down as the video gets longer. As a rough rule of thumb, 16 MB works out to about 128 megabits in total, so a 60-second clip can average a bit over 2 Mbps (minus a little for audio) — enough for decent 720p or modest 1080p. A five-minute clip would have to drop well below 0.5 Mbps, which tends to look poor.

> If a long video has to fit under 16 MB, trim it first. Squeezing several minutes into that space forces the bitrate so low that no encoder can make it look good.

## How to do it with Snapdeft

Snapdeft's [Compressor](/tools/compressor) has a **Fit under 16 MB (WhatsApp)** preset that does the arithmetic for you. It works out a bitrate that keeps the file just under the limit (with a small safety margin), and it runs on your device in the browser, so your videos are never stored on Snapdeft's servers. It's free, like most of Snapdeft's tools, with optional AI ✦ features elsewhere for the jobs that need them.

1. Trim the clip first if it's long — your phone's built-in editor is fine for this.
2. Open the [Compressor](/tools/compressor) and drop in one video or several; it handles a batch queue.
3. Choose **Fit under 16 MB (WhatsApp)**. If the clip is already small enough, it is kept as is.
4. Optionally cap the resolution (for example, Full HD at 1920 px) to give the encoder an easier job.
5. Download the result and send it in WhatsApp as normal media.

If a video is too long to fit at watchable quality, the Compressor will tell you instead of producing a mush of pixels, and suggest trimming it or using the "Small" preset. There is also an **Email (25 MB)** preset for attachments and a custom size option. For a shorter walkthrough of the same steps, see [how to compress a video for WhatsApp](/how-to/compress-video-for-whatsapp).

## Option 4: Share a link instead

For long or very important videos — a wedding speech, a full school concert — a link is often the better choice. Upload the file to a cloud storage service you already use, set the sharing permissions carefully (view-only, and limited to people with the link or specific accounts), and paste the link into WhatsApp. The recipient can stream it or download the original whenever they're on Wi-Fi.

Links also avoid duplicating a huge file into every group member's phone. The downside is that the video now lives on a third-party server, so think about who can access it and remove it when it's no longer needed. If privacy matters to you, our post on [keeping your files private with on-device processing](/blog/keep-your-files-private-on-device-processing) explains the trade-offs.

## Battery, data and storage tips

- **Compress on Wi-Fi and a charger.** Video encoding is demanding work; on a phone, long clips can take a while and warm the device up. A laptop is usually faster.
- **Check WhatsApp's media auto-download settings.** Under Storage and data you can stop large videos from downloading automatically on mobile data — useful for you and worth mentioning to relatives on small data plans.
- **Clean up afterwards.** Compressed copies and WhatsApp's own saved media can pile up. Delete duplicates once they've been sent.
- **Keep the original.** Compression is lossy. Hold on to the full-quality file in your gallery or backup in case you need it later.

## Wrapping up

WhatsApp's video limits aren't going to disappear, but they don't have to ruin your clips. Use HD for a quick quality bump, send as a document when the exact original matters, share a link for long footage, and for everything in between, trim and compress to just under 16 MB yourself so you decide what quality is kept. The same idea works for photos and PDFs too — our [PDF compression explainer](/blog/pdf-compression-explained) covers the document side.`,
  faq: [
    {
      q: "What is the WhatsApp video size limit?",
      a: "For videos sent as regular media, the long-standing limit has been around 16 MB. Sending as a document allows far larger files (WhatsApp has advertised up to 2 GB at the time of writing). Limits change, so check WhatsApp's help center for current figures.",
    },
    {
      q: "Does sending a video as a document keep the original quality?",
      a: "Yes. Documents are sent as the original file without WhatsApp re-encoding them. The trade-off is a larger download, and the recipient opens it as a file rather than watching it inline in the chat.",
    },
    {
      q: "How long a video can fit in 16 MB?",
      a: "It depends on how much quality you accept. Around a minute fits comfortably at 720p or modest 1080p. Several minutes forces the bitrate so low that the video looks blocky, so trim long clips or share a link instead.",
    },
  ],
};
