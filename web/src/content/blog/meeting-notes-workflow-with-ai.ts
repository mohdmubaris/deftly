import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "meeting-notes-workflow-with-ai",
  title: "A Practical Meeting Notes Workflow With AI Transcription",
  description:
    "Before, during and after: get consent, place the mic well, bookmark key moments, then turn transcripts into checked summaries and action items you track.",
  category: "productivity",
  tags: ["meetings", "transcription", "ai", "productivity", "action items"],
  published: "2026-11-18",
  updated: "2026-12-05",
  emoji: "mic",
  tools: ["voice-recorder", "notes"],
  body: `Taking notes while you're also trying to take part in a meeting is a losing game. You either listen well and remember half of it, or write everything down and contribute nothing. Recording the meeting and letting AI draft the transcript and summary solves much of that, but only if you set it up well and check what comes out.

Here's a practical workflow for before, during and after a meeting, using the [Voice Recorder](/tools/voice-recorder) for the recording, transcript and summary, and [Notes & To-do](/tools/notes) for following up on what was agreed.

## Before the meeting: consent and setup

### Always tell people you're recording

This is the step people skip, and it's the most important one. Laws on recording conversations vary a lot between countries, and even between states or regions within a country. Some places allow recording if one participant agrees; others require everyone's consent. Workplace policies and client contracts can add their own rules.

You don't need to become a legal expert to handle this well:

- Say it at the start: "I'd like to record this so I can focus on the conversation and send accurate notes. Is everyone OK with that?"
- If anyone objects, don't record. Take written notes instead.
- For calls, mention it again when latecomers join.
- If you're unsure about the rules where you or the other participants are, check the official guidance for that location or ask your company's legal or HR team.

Being open about recording is also just good manners. People speak more comfortably when they know.

### Prepare the room and the device

- **Charge your phone or laptop** and free up some storage. An hour of audio isn't huge, but a full phone can stop a recording.
- **Silence notifications** so alerts don't interrupt or end up in the audio.
- **Give the recording a clear title** with the date and topic, so you can find it later.
- **Share an agenda.** A summary is only as good as the meeting, and a clear agenda gives the AI clear topics to organize around.

## During the meeting: capture good audio

### Mic placement

Transcription accuracy depends mostly on audio quality. A few simple choices help:

- Put the device **in the middle of the table**, roughly equal distance from everyone, not next to the person nearest the outlet.
- Keep it **away from laptop fans, air vents and coffee machines**.
- Set it on a folded napkin or notebook rather than directly on a hollow table, which carries taps and bumps.
- For larger rooms, an inexpensive external mic can make a real difference.
- On video calls, record from a device that can hear all participants clearly, and ask people to mute when they aren't speaking.

> Ask people not to talk over each other. Overlapping speech is the hardest thing for any transcription system, and for any human note-taker too.

### Bookmark key moments

The Voice Recorder lets you drop **bookmarks** while recording. Tap one when a decision is made, when someone takes on a task, or when a topic you'll need to revisit comes up. Afterward, those bookmarks are much faster to jump to than scrubbing through an hour of audio. A live waveform shows the recording is picking up sound, so you're not surprised by a silent file afterward.

If you recorded on another device, you can upload the audio file (M4A, MP3, WAV, WebM or OGG) instead.

## After the meeting: transcript, summary, review

### Transcription with speaker labels ✦

Run transcription to get a full text version with **speaker labels**, so you can see who said what. The labels start generic (Speaker 1, Speaker 2), and you can rename each speaker once, which updates them everywhere in the transcript. You can search the transcript for a name, a product or a number too.

### AI summary with action items ✦

Next, generate a summary. You get a clean overview of the discussion plus a list of **action items** you can tick off as they're completed.

Transcription and summaries are AI features marked with the ✦ sparkle. They use AI credits: you get a few free every day, and the Plus and Pro plans include more, while recording itself is free. Only the audio or text you choose to process is sent securely to an AI provider to produce the result, and Snapdeft doesn't store it afterwards.

### Verify before you share

AI drafts are a huge time saver, but they're drafts. Before sending anything:

1. **Check names and numbers.** Figures, dates, prices and people's names are where transcription errors matter most.
2. **Check owners and deadlines.** Make sure each action item lists the right person and that nothing was invented or merged. Jump to your bookmarks to confirm.
3. **Look for what's missing.** Decisions sometimes come out as a quiet "OK, let's do that", which a summary can skip.
4. **Watch for sensitive content.** Remove off-the-record comments, personal details or anything that shouldn't go to the wider group.
5. **Keep the nuance.** A summary might turn "we might consider" into "we agreed to". Fix the tone where it matters.

A five-minute review protects your credibility far more than a perfect-looking but wrong summary.

## Sharing and exporting

Once you're happy with it, export the notes in the format your team uses:

| Export | Best for |
|---|---|
| Word (.docx) | Formal minutes, editing with tracked changes |
| Copy for Notes / Google Docs | Pasting into a shared doc or an email |
| Markdown (.md) | Wikis, project tools and note apps |
| Text (.txt) | Plain archives and quick sharing |

A good follow-up email has three parts: a two- or three-line summary, the list of decisions, and the action items with owners and dates. Send it the same day while the meeting is fresh, and ask people to reply with corrections.

## Turn action items into real tasks

Action items in an email tend to be forgotten by Thursday. Move your own into a task list with due dates and reminders:

- Add each of your items to a list in [Notes & To-do](/tools/notes), with a due date and a reminder.
- For quick capture on the way out of the room, use **Voice → to-do** ✦: just say what you need to do, and AI turns it into a tidy to-do list. Our guide on [turning voice notes into to-do lists](/blog/voice-notes-to-to-do-lists) walks through it.
- Notes and to-dos stay on your device, and you can back them up to your own drive.
- At the start of the next meeting, review last time's action items first. It closes the loop and keeps everyone honest.

## A quick checklist

- Agenda shared in advance
- Everyone told about the recording, and OK with it
- Device charged, silenced and centrally placed
- Bookmarks dropped at decisions and task assignments
- Transcript speakers renamed
- Summary and action items checked against the audio
- Notes exported and sent the same day
- Your action items added as tasks with reminders

## Wrapping up

AI won't run your meetings for you, but it removes the most tedious part: writing everything down. Ask for consent, capture clean audio, bookmark the moments that matter, and treat the transcript and summary as a strong first draft you verify. Then turn the action items into tasks so they actually get done. For more detail on the recording side, see our guide on how to [record meeting notes](/how-to/record-meeting-notes).`,
  faq: [
    {
      q: "Do I need permission to record a meeting?",
      a: "Recording laws vary between countries and regions, and some require everyone's consent. The safest habit is to tell everyone at the start, record only if they agree, and check local rules or your company's policy if you're unsure.",
    },
    {
      q: "How accurate are AI meeting summaries?",
      a: "They're usually a good first draft, but they can get names, numbers, owners and tone wrong, or miss quiet decisions. Review the summary against the transcript and your bookmarks before sharing it.",
    },
    {
      q: "Can I export meeting notes to Word or Google Docs?",
      a: "Yes. The Voice Recorder exports to Word (.docx), Markdown and plain text, and has a copy option formatted for pasting into Notes or Google Docs.",
    },
  ],
};
