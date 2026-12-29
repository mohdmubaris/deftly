import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "transcribe-voice-memos",
  title: "How to Transcribe Voice Memos From Your iPhone or Android",
  description:
    "Get voice memos off your phone, turn them into text with speaker labels, improve accuracy with better recording habits, then edit and export the transcript.",
  category: "productivity",
  tags: ["transcription", "voice memos", "iphone", "android", "speech to text"],
  published: "2026-09-22",
  emoji: "mic",
  cover: "/blog/transcribe-voice-memos.webp",
  tools: ["voice-recorder"],
  body: `Voice memos are the easiest way to capture an interview, a lecture, a brainstorm or a thought you had while driving. They are also one of the hardest things to search, skim or quote later. Twenty minutes of audio might contain one sentence you need, and finding it means listening all over again. Turning memos into text fixes that. This guide covers how to get recordings off your phone, how to transcribe them with speaker labels, how to get more accurate results, and what to do with the transcript afterward.

## Step 1: Get the memo off your phone

If you record directly in the [Voice Recorder](/tools/voice-recorder) on the Snapdeft website or in the iPhone or Android app, you can skip this step: the recording is already where you need it. For memos made in your phone's built-in recorder, you need to share or save the file first.

### On iPhone

1. Open the **Voice Memos** app and tap the recording
2. Tap the **more** button (three dots) and choose **Share**
3. Pick **Save to Files** to keep a copy you can upload from a browser, or AirDrop it to your Mac

iPhone voice memos are usually saved as M4A files. The exact menu layout can change between iOS versions, so if you don't see these options, look for a share icon on the recording itself.

### On Android

Recorder apps differ a lot between phone makers, so names will vary. In most of them you can long-press or open a recording and choose **Share**, then save it to Files or Google Drive, or send it to your computer. Depending on the app, recordings are often M4A, MP3, AAC or OGG files.

## Step 2: Upload or record

The Voice Recorder accepts common audio formats, including **M4A, MP3, WAV, WebM, OGG, Opus, AAC and FLAC**, as well as MP4 files that contain audio. That covers the default output of most phone recorders and many video apps.

You can also record straight into the tool. It shows a live waveform while you record, and you can drop bookmarks at important moments so they are easy to find later. If the start or end of a recording is just setup chatter, the trim panel lets you cut it before you transcribe.

> Trim before transcribing. Removing a few minutes of silence or "can everyone hear me" makes the transcript shorter to read and avoids spending AI credits on audio you don't need.

## Step 3: Transcribe with speaker labels ✦

Recording, playback, trimming and bookmarks are free and unlimited because they run in your browser or on your device. Transcription is one of the optional AI features, marked with ✦. It uses AI credits: you get a few free each day, and the Plus and Pro plans include more.

When you transcribe, the transcript comes back split by speaker, labeled generically at first (for example, Speaker 1 and Speaker 2). You can rename each label to the person's real name, and the change applies throughout the transcript. That makes an interview or meeting far easier to read than one long block of text.

Only the recording you choose is sent to an AI provider to produce the transcript, and Snapdeft doesn't store it. If you'd like more on handling recordings privately, our article on [on-device processing](/blog/keep-your-files-private-on-device-processing) explains which parts of Snapdeft run locally and which don't.

Once you have a transcript, you can also ask for a summary with action items ✦, which is useful for meetings. For a full meeting routine, see [how to record meeting notes](/how-to/record-meeting-notes).

## Getting a more accurate transcript

Speech recognition has improved a lot, but it still depends heavily on what it hears. Most transcription errors trace back to the recording, not the software. A few habits make a real difference:

- **Keep the microphone close.** A phone a short distance from the speaker picks up far clearer speech than one across the room. For a two-person interview, place it between you.
- **Cut background noise.** Air conditioning, traffic, cafe music and keyboard typing all compete with voices. Move somewhere quieter if you can, and close windows.
- **Avoid crosstalk.** When two people talk at once, both lines suffer and speaker labels get confused. In group recordings, a gentle "one at a time" helps.
- **Don't cover the mic.** Phones often have the microphone at the bottom edge. Holding the phone or resting it on a soft surface can muffle it.
- **Speak names and jargon clearly.** Product names, acronyms and unusual surnames are the words most often misheard. Spelling them out once in the recording can help you correct them later.
- **Check your levels.** A quick test recording before an important interview will catch a muted or distant microphone.

Accents, fast speech and multiple languages in one recording can all lower accuracy. None of these make transcription useless, but they mean you should plan to review the text rather than trust it blindly.

## Step 4: Review and edit

Treat an AI transcript as a solid first draft. Before you quote it, share it or rely on it, skim it with the audio nearby. Tapping a line in the transcript jumps playback to that point, so checking a suspicious word only takes a moment.

Things worth checking:

| What to check | Why |
|---|---|
| Names and technical terms | The most common source of errors |
| Numbers, dates and amounts | A single wrong digit can change the meaning |
| Speaker labels | Short interjections are sometimes assigned to the wrong person |
| Quotes you plan to publish | Always verify against the audio before attributing words to someone |

Renaming speakers early in the review makes the rest of the reading much easier.

## Step 5: Export and use the text

When the transcript looks right, you have several ways to take it with you:

- **Copy** the whole thing and paste it into an email, Google Docs or your notes app
- **Download as .txt** for plain text that opens anywhere
- **Download as .md** (Markdown) if you keep notes in a tool that understands headings and lists
- **Download as .docx** to open it in Word or upload it to Google Docs

Exports include the summary and speaker names when you have them. If the memo was full of tasks rather than discussion, the [Notes](/tools/notes) tool has its own voice-to-to-do feature ✦, covered in [turning voice notes into a to-do list](/how-to/voice-notes-to-todo-list).

## Wrapping up

Transcribing voice memos takes three things: getting the file off your phone, a decent recording to start with, and a few minutes of review afterward. Do those, and hours of audio become text you can search, quote and share. Start with your next memo, keep the phone close to whoever is talking, and spend the time you save on the parts of the work that need you.`,
  faq: [
    {
      q: "Which audio formats can I upload for transcription?",
      a: "The Voice Recorder accepts common formats including M4A (the usual iPhone Voice Memos format), MP3, WAV, WebM, OGG, Opus, AAC and FLAC, plus MP4 files that contain audio.",
    },
    {
      q: "Is transcription free?",
      a: "Recording, trimming and playback are free and unlimited. Transcription with speaker labels is an AI feature marked with ✦ that uses AI credits. You get a few free credits each day, and the Plus and Pro plans include more.",
    },
    {
      q: "Is my recording stored when I transcribe it?",
      a: "For AI features, only the recording you choose is sent to an AI provider to create the transcript, and Snapdeft doesn't store it. Download the audio or export the transcript if you want to keep a copy.",
    },
  ],
};
