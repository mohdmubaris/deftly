import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "mp4-vs-mov-vs-webm",
  title: "MP4 vs MOV vs WebM: Which Video Format Should You Use?",
  description:
    "MP4, MOV and WebM are containers, not quality levels. Learn what each is for, why some videos won't play, and which one to choose for chat, web and editing.",
  category: "video",
  tags: ["mp4", "mov", "webm", "video formats", "codecs"],
  published: "2026-12-15",
  emoji: "clamp",
  tools: ["compressor"],
  body: `Your phone saves a MOV, the website wants an MP4, and the clip you downloaded is a WebM. The letters after the dot cause a lot of confusion because they describe the box a video comes in, not what is inside the box.

## Container and codec

A video file has two layers:

- The **container** is the file type: MP4, MOV or WebM. It holds the picture, the sound and details such as rotation and subtitles.
- The **codec** is how the picture was compressed: H.264, HEVC (also called H.265), VP9 or AV1 are the common ones.

When a video refuses to play, the codec is usually the reason. Two files that both end in .mp4 can behave differently, because one contains H.264, which plays almost everywhere, and the other contains HEVC, which some browsers and older computers can't open.

## The three formats compared

| | MP4 | MOV | WebM |
|---|---|---|---|
| Comes from | The MPEG standards group | Apple | Google and the open web |
| Usual codecs | H.264, HEVC, AV1 | H.264, HEVC, ProRes | VP8, VP9, AV1 |
| Plays on phones | Yes | iPhone yes, Android usually | Android yes, iPhone on recent versions |
| Accepted by chat and upload forms | Almost always | Often | Sometimes |
| Good for | Sharing | Editing on a Mac | Video inside web pages |

## Choose MP4 for sharing

If you don't know what the other person uses, send an **MP4 with H.264**. Phones, televisions, browsers and messaging apps have supported that combination for many years. It isn't the smallest option available, but it is the one least likely to come back with "it won't open".

## Choose MOV for editing

MOV and MP4 are close relatives, and a MOV from an iPhone often contains the same picture data an MP4 would. MOV is the better home for high-quality editing codecs such as ProRes, so keep it while you are still cutting in Final Cut or iMovie. Export to MP4 when you are finished.

iPhones record HEVC by default. If other people often can't open your clips, go to Settings, Camera, Formats and pick Most Compatible. New videos will use H.264 and take up more space.

## Choose WebM for websites

WebM was made for browsers. With VP9 or AV1 it can be smaller than H.264 at a similar quality, which helps pages load faster. Sites that care about this usually publish both, a WebM first and an MP4 as the fallback.

## Does converting lose quality?

It depends on what changes. Moving the same picture data from MOV to MP4 is only a change of box and loses nothing. Compressing the picture again, to make it smaller or to switch codec, always throws away some detail. Do it once, from the best copy you have, instead of re-compressing something that has already been compressed twice.

## File size is mostly bitrate

People often switch format hoping for a smaller file. What decides the size is the **bitrate**, the amount of data used per second, together with the length. Resolution matters because a larger picture needs a higher bitrate to look good. To shrink a clip, in order of effect:

1. Trim the parts nobody needs.
2. Lower the resolution. 1080p is plenty for a phone screen, and 720p is often fine.
3. Lower the bitrate.

Snapdeft's [Compressor](/tools/compressor) handles the last two for you. Choose a target size, including one made for WhatsApp, and it saves an MP4 without uploading the clip. The [WhatsApp guide](/how-to/compress-video-for-whatsapp) walks through it, and [this article](/blog/send-large-videos-on-whatsapp) explains the limits.

## Quick answers

- Sending to someone: **MP4**
- Uploading to a form or social network: **MP4**
- Still editing on a Mac: **MOV**
- Background video on a web page: **WebM plus MP4**
- Not sure: **MP4**`,
  faq: [
    { q: "Can I just rename .mov to .mp4?", a: "Sometimes it plays, because the two containers are similar, but the file inside hasn't changed and strict apps may reject it. Converting it properly is safer." },
    { q: "Why does my video have sound but no picture?", a: "The app understands the audio but not the video codec, which is often HEVC from an iPhone. Convert the clip to an H.264 MP4, or open it in another player." },
    { q: "Is AV1 better than MP4?", a: "They aren't alternatives. AV1 is a codec and MP4 is a container that can hold it. AV1 makes smaller files, but older devices can't play it yet." },
  ],
};
