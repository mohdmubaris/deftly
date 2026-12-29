import type { BlogPost } from "./types";

export const post: BlogPost = {
  slug: "meeting-minutes-template",
  title: "Meeting Minutes Template: What to Include and How to Write Them",
  description:
    "A plain meeting minutes template with the sections that matter, formal vs informal minutes, and how to draft them from a recording and AI summary, then verify.",
  category: "productivity",
  tags: ["meeting minutes", "template", "meetings", "transcription", "productivity"],
  published: "2026-10-28",
  emoji: "memo",
  cover: "/blog/meeting-minutes-template.webp",
  tools: ["voice-recorder", "notes"],
  body: `Meeting minutes are the written record of what a group discussed, decided and agreed to do. Good minutes save time: people who missed the meeting can catch up in two minutes, and nobody has to argue later about who promised what. Bad minutes are either a wall of transcribed chatter or so thin that they are useless. This guide explains what minutes should contain, gives you a plain template you can copy, covers the difference between formal and informal minutes, and shows how to use a recording and an AI summary as a starting draft without handing over your judgment.

## What meeting minutes should contain

Minutes are not a transcript. Their job is to capture the **outcome** of the meeting, with just enough context to make that outcome clear. At a minimum, good minutes include:

- **The basics:** meeting name, date, time and location or video link
- **Attendees:** who was there, who sent apologies, and who chaired and took the minutes
- **Agenda items:** listed in the order they were discussed
- **Key points:** a short summary of the discussion on each item, not every comment
- **Decisions:** what was agreed, stated plainly
- **Action items:** what will be done, by whom and by when
- **Next meeting:** date and time, if known

The most valuable parts are decisions and action items. If someone reads nothing else, they should be able to see what changed and what they are expected to do.

## A meeting minutes template

Copy this structure into your notes app or document and fill it in. Keep each section short.

- **Meeting:** [name or purpose]
- **Date and time:** [date, start and end time]
- **Location:** [room or video link]
- **Chair:** [name]
- **Minute taker:** [name]
- **Present:** [names]
- **Apologies:** [names]
- **Agenda item 1:** [title], followed by a two- to four-sentence summary of the discussion
- **Decision:** [what was agreed, or "No decision; carried to next meeting"]
- **Agenda item 2:** [title], with its summary and decision
- **Any other business:** [brief notes]
- **Next meeting:** [date, time, location]

Then end the minutes with an action item table like this one:

| Action | Owner | Due | Status |
|---|---|---|---|
| Send revised budget to the finance team | Priya | Friday | Open |
| Book venue for the spring event | Tom | End of month | Open |
| Confirm supplier pricing | Ana | Next meeting | Open |

Writing actions in a table makes them easy to scan, and the Status column lets you reuse the table at the start of the next meeting to review progress.

> Phrase every action as a verb with an owner and a date. "Budget" is a topic. "Priya to send the revised budget to finance by Friday" is an action someone can complete.

## Formal vs informal minutes

Not every meeting needs the same level of detail. The right style depends on who will read the minutes and whether they have any official status.

| | Formal minutes | Informal minutes |
|---|---|---|
| Typical use | Boards, committees, associations, councils, shareholder meetings | Team check-ins, project meetings, one-to-ones |
| Detail | Motions, who proposed and seconded, voting results | Key points, decisions and actions only |
| Approval | Usually reviewed and approved at the next meeting | Usually just shared after the meeting |
| Tone | Neutral, third person, past tense | Plain and brief |
| Record keeping | Often kept as an official record | Kept as long as they are useful |

If your organization has its own rules for formal minutes, such as bylaws or a governance policy, follow those. Requirements for some bodies are set by law or regulation and differ by country and organization type, so check your own governing documents or an advisor rather than relying on a general template.

For most workplace meetings, informal minutes are enough. A short summary, a list of decisions and an action table often covers it.

## Using a recording and AI summary as a draft ✦

Writing minutes while also taking part in the discussion is hard. One practical approach is to record the meeting and use the recording as raw material for the minutes.

With the [Voice Recorder](/tools/voice-recorder), you can record in the browser or in the iPhone or Android app, drop bookmarks at important moments, and then create a transcript with **speaker labels** ✦. From the transcript, you can generate a **summary with action items** ✦. Recording is free; transcription and summaries are optional AI features that use AI credits, with a few free each day and more on the Plus and Pro plans. Only the recording you choose is sent to an AI provider, and Snapdeft doesn't store it.

A sensible workflow looks like this:

1. Record the meeting, adding bookmarks when decisions are made
2. Transcribe it and rename the speaker labels to people's names
3. Generate a summary with action items
4. Paste the summary into your template and edit it into minutes
5. Check every decision and action against the transcript or audio
6. Export or copy the final version and share it

The recorder can export the transcript and summary as .txt, .md or .docx, or copy everything to paste into an email or document. For a deeper walkthrough of this routine, see [a practical meeting notes workflow with AI](/blog/meeting-notes-workflow-with-ai) and the step-by-step guide to [recording meeting notes](/how-to/record-meeting-notes).

### Why you must verify the draft

An AI summary is a draft, not a record. It can miss nuance, merge two separate points, attribute a comment to the wrong person, or describe something as decided when the group was only discussing it. That matters, because minutes are often what people rely on later.

Before you share, check:

- **Every decision:** was it actually agreed, or only proposed?
- **Every action:** is the owner right, and did they agree to the date?
- **Names and numbers:** figures, dates and spellings are common errors
- **Sensitive content:** remove anything that shouldn't be in a shared record, such as personal matters discussed in passing

If you're the minute taker, you are responsible for the final text, regardless of how the draft was produced.

## Ask for consent before recording

Always tell people before you record a meeting, and get their agreement. It is good practice and builds trust, and in many places it is also a legal requirement. Rules on recording conversations vary by country, state and workplace, and some require the consent of everyone present. Check the rules that apply to you and your organization's policies.

A simple approach is to say at the start: "I'd like to record this so I can write accurate minutes. The recording is only for that. Is everyone OK with it?" If anyone objects, don't record, and take notes by hand instead. For video calls, a short note in the meeting invitation gives people notice in advance.

## Turning actions into follow-up

Minutes only matter if the actions happen. After you share them, copy your own action items into [Notes](/tools/notes) as to-dos with due dates and reminders, so they don't depend on remembering an email. Notes is free and keeps your to-dos on your device. At the next meeting, open the previous action table and go through the Status column first.

## Wrapping up

Good minutes are short, structured and focused on decisions and actions. Use the template above, choose a formal or informal style to suit the meeting, and get consent before recording. A recording and AI summary can do most of the drafting, as long as you check every decision and action before the minutes go out.`,
  faq: [
    {
      q: "How detailed should meeting minutes be?",
      a: "Detailed enough that someone who missed the meeting understands what was decided and what they need to do. For most meetings, that means a short summary per agenda item, the decisions and an action table. Formal meetings may also need motions and vote results.",
    },
    {
      q: "Can AI write my meeting minutes?",
      a: "AI can produce a useful first draft from a recording, including a summary and action items. You still need to check decisions, owners, dates and names against the transcript or audio before sharing, because summaries can contain mistakes.",
    },
    {
      q: "Do I need permission to record a meeting?",
      a: "You should always tell participants and get their agreement. In many places consent is also legally required, sometimes from everyone present. Rules vary by location and organization, so check the ones that apply to you.",
    },
  ],
};
